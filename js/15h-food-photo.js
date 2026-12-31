/* ---------------------------------------------------
   15h-food-photo.js
   ---------------------------------------------------
   Essenstracker: Mahlzeit fotografieren oder beschreiben (Textfeld der Essensliste, 15g). Das Foto geht verkleinert und ohne Standort an den
   eigenen Server (worker/index.mjs), der Foto oder Text von Claude Sonnet schätzen lässt. Eingetragen wird
   erst nach der Vorschau, über denselben Weg wie die Essensliste (15g-food-json.js).

   Die App ist öffentlich: Hier darf NIE ein API-Key oder Kopplungscode stehen. Das Handy weist
   sich mit einem eigenen Schlüsselpaar aus. Der private Teil ist nicht auslesbar
   (extractable: false), liegt nur in IndexedDB und ist in keiner Sicherung enthalten.
--------------------------------------------------- */
const FT_PHOTO_SERVER = 'https://essensfoto.einmoritz.workers.dev';
const FT_PHOTO_DEVICE_KEY = 'fotoGeraet';
const FT_PHOTO_MAX_EDGE = 1024; // mehr Pixel kosten mehr, ohne dass die Schätzung merklich besser wird
const FT_PHOTO_TIMEOUT_MS = 90000;
const FT_PHOTO_ERRORS = {
  offline: 'Keine Verbindung. Dafür brauchst du Internet.',
  timeout: 'Die Analyse hat zu lange gedauert. Bitte versuch es noch einmal.',
  not_paired: 'Dieses Handy ist nicht mehr gekoppelt. Kopple es in den Einstellungen unter „Essen“ neu.',
  clock: 'Die Uhrzeit deines Handys weicht ab. Stell sie auf automatisch und versuch es noch einmal.',
  bad_code: 'Der Code stimmt nicht, ist abgelaufen oder wurde schon benutzt.',
  daily_limit: 'Das Tageslimit für Fotos ist erreicht. Morgen geht es weiter.',
  monthly_limit: 'Das Monatslimit von 5 $ ist erreicht. Nächsten Monat geht es weiter.',
  no_credit: 'Das Guthaben bei Cloudflare ist aufgebraucht.',
  no_food: 'Auf dem Foto ist kein Essen zu erkennen.',
  bad_image: 'Dieses Bild lässt sich nicht lesen. Nimm bitte ein anderes.',
  too_large: 'Dieses Bild ist zu groß. Nimm bitte ein anderes.',
};
// Abweichende Meldungen, wenn Text statt eines Fotos ausgewertet wird
const FT_TEXT_ERRORS = {
  daily_limit: 'Das Tageslimit für Texte ist erreicht. Morgen geht es weiter.',
  no_food: 'Darin habe ich kein Essen gefunden. Schreib zum Beispiel „Mittags Nudeln mit Pesto“.',
  text_too_long: 'Das ist zu viel auf einmal. Teil es bitte auf.',
};
const FT_PHOTO_ERROR_FALLBACK = 'Die Analyse hat nicht geklappt. Bitte versuch es später noch einmal.';
// Fertiges Ergebnis, dessen Fenster inzwischen geschlossen wurde: bezahlt, also nicht wegwerfen
let ftPhotoWaiting = null;

function ftPhotoErrorText(code, forText){ return (forText && FT_TEXT_ERRORS[code]) || FT_PHOTO_ERRORS[code] || FT_PHOTO_ERROR_FALLBACK; }
// Alle Nährwerte eines Eintrags auf eine andere Menge umrechnen. Gerechnet wird immer vom
// ursprünglichen Eintrag aus, damit mehrfaches Ändern keine Rundungsfehler ansammelt.
function ftPhotoScaleItem(item, amountG){
  const factor = amountG / item.amountG;
  const scaled = v => Math.round(v * factor * 1000) / 1000;
  const out = { ...item, amountG };
  ['kcal', 'p', 'c', 'f', 'fiber', 'sugar', 'salt'].forEach(k => { if (item[k] !== undefined) out[k] = scaled(item[k]); });
  if (item.micro) out.micro = Object.fromEntries(Object.entries(item.micro).map(([k, v]) => [k, scaled(v)]));
  return out;
}

/* ============ Gerät und Server ============ */
// Direkt über IndexedDB statt loadJSON()/saveJSON(): Deren Ausweichwege wandeln in JSON um,
// ein CryptoKey ginge dabei still verloren.
async function ftPhotoLoadDevice(){
  const db = await openIDB();
  return (db && await idbGet(db, FT_PHOTO_DEVICE_KEY)) || null;
}
async function ftPhotoForgetDevice(){
  const db = await openIDB();
  if (db) await idbDelete(db, FT_PHOTO_DEVICE_KEY);
}
function ftPhotoBase64(buffer){
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
async function ftPhotoFetch(path, body, headers){
  if (navigator.onLine === false) throw new Error('offline');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FT_PHOTO_TIMEOUT_MS);
  try{
    const res = await fetch(FT_PHOTO_SERVER + path, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers }, signal: abort.signal, credentials: 'omit' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'server_error'), { fromServer: true });
    return data;
  }catch(e){
    if (e.fromServer) throw e;
    throw new Error(abort.signal.aborted ? 'timeout' : 'offline');
  }finally{ clearTimeout(timer); }
}
// Anfrage mit Unterschrift dieses Handys (Gegenstück: authenticate() in worker/index.mjs)
async function ftPhotoCall(path, data){
  const device = await ftPhotoLoadDevice();
  if (!device) throw new Error('not_paired');
  const enc = new TextEncoder();
  const body = JSON.stringify(data || {});
  const time = String(Date.now()), nonce = crypto.randomUUID();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(body)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.privateKey, enc.encode([path, time, nonce, hash].join('\n')));
  return ftPhotoFetch(path, body, { 'x-device': device.id, 'x-time': time, 'x-nonce': nonce, 'x-signature': ftPhotoBase64(signature) });
}
async function ftPhotoPair(code){
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const { x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const db = await openIDB();
  // Erst prüfen, ob das Handy den Schlüssel behalten kann, sonst wäre der Einmalcode verbraucht
  if (!db || !await idbSet(db, FT_PHOTO_DEVICE_KEY + 'Neu', pair.privateKey)) throw new Error('storage');
  try{
    const { deviceId } = await ftPhotoFetch('/pair', JSON.stringify({ code, publicKey: { x, y } }));
    if (!await idbSet(db, FT_PHOTO_DEVICE_KEY, { id: deviceId, privateKey: pair.privateKey })) throw new Error('storage');
  }finally{ await idbDelete(db, FT_PHOTO_DEVICE_KEY + 'Neu'); }
}
// Verkleinert auf FT_PHOTO_MAX_EDGE. Das Neuzeichnen entfernt nebenbei alle Zusatzdaten wie den Standort.
async function ftPhotoShrink(file){
  let bitmap;
  try{ bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch(e){ throw new Error('bad_image'); }
  const scale = Math.min(1, FT_PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // durchsichtige Bilder würden sonst schwarz
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

/* ============ Fenster ============ */
function ftPhotoSheetHTML(id, title, body){
  return `
    <div class="sheet" id="${id}" role="dialog" aria-label="${title}">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">${title}</div>
        <button class="sheet-close" id="ftPhotoClose" aria-label="Schließen">${ftIconX()}</button>
      </div>
      <div class="sheet-body">${body}</div>
    </div>`;
}
// Licht am Boden von Textfeld oder Foto, solange die KI arbeitet (.ai-beam in css/styles.css).
// field braucht eine eigene Hülle mit der Klasse ai-beam-host.
function ftSetAiBeam(field, on){
  const host = field.parentElement;
  let beam = host.querySelector('.ai-beam');
  if (on && !beam){
    const { borderRadius, backgroundColor, backgroundImage } = getComputedStyle(field);
    beam = document.createElement('div');
    beam.className = 'ai-beam';
    beam.setAttribute('aria-hidden', 'true');
    Object.assign(beam.style, { borderRadius, backgroundColor, backgroundImage });
    beam.style.setProperty('--beam-r', borderRadius);
    beam.innerHTML = '<span class="ai-beam-floor"><i></i></span><span class="ai-beam-edge"><i></i></span>';
    host.appendChild(beam);
    host.classList.add('lit');
    // 176 Grad: Lage des hellen Kopfs im Verlauf (--beam-head)
    const angles = ftBeamAngles(field.offsetWidth, field.offsetHeight).map(a => ({ '--beam-angle': `${a - 176}deg` }));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) beam.animate(angles, { duration: 3200, iterations: Infinity });
    void beam.offsetWidth; // Ausgangszustand festhalten, damit das Licht einblendet
  }
  if (!beam) return;
  beam.classList.toggle('on', on);
  if (!on) setTimeout(() => { if (!beam.classList.contains('on')){ beam.remove(); host.classList.remove('lit'); } }, 500);
}
// Winkel für gleiches Tempo rundherum: Bei gleichmäßiger Drehung würde der Strahl über die
// langen Seiten eines breiten Felds rasen. Gleiche Wegstücke auf dem Rand, umgerechnet in Grad.
function ftBeamAngles(w, h, steps = 48){
  const out = [];
  for (let n = 0; n <= steps; n++){
    let d = (n % steps) / steps * 2 * (w + h), x, y; // ab oben links im Uhrzeigersinn
    if (d < w){ x = d; y = 0; }
    else if ((d -= w) < h){ x = w; y = d; }
    else if ((d -= h) < w){ x = w - d; y = h; }
    else { x = 0; y = h - (d - w); }
    let a = Math.atan2(x - w / 2, h / 2 - y) * 180 / Math.PI;
    while (n && a <= out[n - 1]) a += 360;
    out.push(a);
  }
  return out;
}
async function ftOpenPhotoSheet(meal){
  if (!await ftPhotoLoadDevice()){ ftOpenPhotoAccessSheet(() => ftOpenPhotoSheet(meal)); return; }
  if (ftPhotoWaiting){ const waiting = ftPhotoWaiting; ftPhotoWaiting = null; ftOpenPhotoResult(waiting); return; }
  const date = ftCurrentDate || ftTodayISO();
  let dataUrl = '';
  ftOpenOverlay(ftPhotoSheetHTML('ftPhotoSheet', 'Mahlzeit fotografieren', `
    <div class="unit-toggle ft-add-meals" role="group" aria-label="Mahlzeit">
      ${FT_MEAL_KEYS.map(m => `<button type="button" data-photo-meal="${m}" aria-label="${FT_MEAL_LABELS[m]}">${FT_MEAL_SHORT[m]}</button>`).join('')}
    </div>
    <div class="ai-beam-host"><img class="ft-photo-img" id="ftPhotoImg" alt="Dein Foto" hidden></div>
    <div class="ft-photo-pick">
      <button class="ft-btn-ghost" id="ftPhotoTake" type="button">Foto aufnehmen</button>
      <button class="ft-btn-ghost" id="ftPhotoGallery" type="button">Aus Galerie</button>
    </div>
    <input type="file" id="ftPhotoCamera" accept="image/*" capture="environment" class="hidden">
    <input type="file" id="ftPhotoFile" accept="image/*" class="hidden">
    <div id="ftPhotoMore" hidden>
      <label class="field-label" for="ftPhotoHint">Hinweis (freiwillig)</label>
      <input class="text-input" id="ftPhotoHint" type="text" maxlength="200" placeholder="z. B. mit viel Öl, halbe Portion" autocomplete="off" enterkeyhint="done">
      <button class="ft-btn-primary" id="ftPhotoGo" type="button">Analysieren</button>
    </div>
    <div class="ft-list-error" id="ftPhotoError" role="alert"></div>
    <div class="ft-photo-status" id="ftPhotoStatus" role="status"></div>
  `));
  const byId = id => document.getElementById(id);
  const sheet = byId('ftPhotoSheet');
  const mealBtns = [...sheet.querySelectorAll('[data-photo-meal]')];
  const markMeal = () => mealBtns.forEach(b => {
    b.classList.toggle('active', b.dataset.photoMeal === meal);
    b.setAttribute('aria-pressed', b.dataset.photoMeal === meal);
  });
  mealBtns.forEach(b => { b.onclick = () => { meal = b.dataset.photoMeal; markMeal(); }; });
  markMeal();
  byId('ftPhotoClose').onclick = ftCloseOverlay;
  byId('ftPhotoTake').onclick = () => byId('ftPhotoCamera').click();
  byId('ftPhotoGallery').onclick = () => byId('ftPhotoFile').click();
  byId('ftPhotoHint').onkeydown = ev => { if (ev.key === 'Enter') ev.target.blur(); };
  const picked = async ev => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    byId('ftPhotoError').textContent = '';
    try{ dataUrl = await ftPhotoShrink(file); }
    catch(e){ if (sheet.isConnected) byId('ftPhotoError').textContent = ftPhotoErrorText(e.message); return; }
    if (!sheet.isConnected) return;
    byId('ftPhotoImg').src = dataUrl;
    byId('ftPhotoImg').hidden = false;
    byId('ftPhotoMore').hidden = false;
  };
  byId('ftPhotoCamera').onchange = picked;
  byId('ftPhotoFile').onchange = picked;
  byId('ftPhotoGo').onclick = async () => {
    const controls = [...sheet.querySelectorAll('.sheet-body button, .sheet-body input')];
    controls.forEach(el => { el.disabled = true; });
    byId('ftPhotoError').textContent = '';
    ftSetAiBeam(byId('ftPhotoImg'), true);
    byId('ftPhotoStatus').textContent = 'Dein Foto wird analysiert.';
    let error = '';
    try{
      const { entries } = await ftPhotoCall('/analyze', { image: dataUrl.slice(dataUrl.indexOf(',') + 1), hint: byId('ftPhotoHint').value });
      if (ftPhotoShowEntries(entries.map(e => ({ ...e, date, meal })), sheet, 'Foto')) return;
    }catch(e){ error = e.message; }
    if (!sheet.isConnected) return;
    controls.forEach(el => { el.disabled = false; });
    ftSetAiBeam(byId('ftPhotoImg'), false);
    byId('ftPhotoStatus').textContent = '';
    byId('ftPhotoError').textContent = ftPhotoErrorText(error);
  };
}

// Prüft die Antwort so streng wie eine eingefügte Liste und zeigt sie. false = unbrauchbar.
// Wurde das Fenster inzwischen geschlossen, wartet das Ergebnis auf den nächsten Tipp.
function ftPhotoShowEntries(entries, sheet, tile){
  const { items } = ftParseFoodList(JSON.stringify({ type: FT_LIST_TYPE, version: 1, entries }), ftTodayISO());
  if (!items || !items.every(i => i.amountG > 0)) return false;
  if (sheet.isConnected && sheet.classList.contains('open')) ftOpenPhotoResult(items);
  else { ftPhotoWaiting = items; ftToast(`Auswertung fertig. Tippe wieder auf „${tile}“.`); }
  return true;
}

// Vorschau: Mengen ändern, Falsches entfernen, dann eintragen
function ftOpenPhotoResult(originals){
  const order = i => i.date + FT_MEAL_KEYS.indexOf(i.meal);
  let rows = [...originals].sort((a, b) => order(a).localeCompare(order(b))).map(item => ({ item, now: item }));
  ftOpenOverlay(ftPhotoSheetHTML('ftPhotoResult', 'Erkannt', `
    <div class="ft-list-note">Die Werte sind geschätzt. Passt eine Menge nicht, ändere sie, der Rest rechnet sich um.</div>
    <div id="ftPhotoRows"></div>
    <div class="ft-list-note" id="ftPhotoMicro"></div>
    <button class="ft-btn-primary" id="ftPhotoSave" type="button"></button>
  `));
  const byId = id => document.getElementById(id);
  const save = byId('ftPhotoSave');
  const valid = () => rows.length && rows.every(r => r.now);
  const macros = i => `${Math.round(i.p)}\u00a0g\u00a0P · ${Math.round(i.c)}\u00a0g\u00a0K · ${Math.round(i.f)}\u00a0g\u00a0F`;
  const total = () => {
    const kcal = Math.round(rows.reduce((sum, r) => sum + (r.now ? r.now.kcal : 0), 0));
    save.disabled = !valid();
    save.textContent = valid() ? `Eintragen · ${kcal.toLocaleString('de-DE')} kcal` : rows.length ? 'Menge fehlt' : 'Nichts mehr übrig';
  };
  const draw = () => {
    byId('ftPhotoRows').innerHTML = rows.map((r, n) => `
      ${n && order(rows[n - 1].item) === order(r.item) ? '' : `<div class="ft-section-label">${ftDateLabel(r.item.date)} · ${FT_MEAL_LABELS[r.item.meal]}</div>`}
      <div class="ft-list-row ft-photo-row">
        <div class="ft-photo-main">
          <div class="ft-list-name">${ftEscapeHTML(r.item.name)}</div>
          <div class="result-sub" data-photo-sub="${n}">${macros(r.now || r.item)}</div>
        </div>
        <label class="ft-photo-amount"><input type="text" inputmode="numeric" maxlength="4" value="${r.now ? r.now.amountG : ''}" data-photo-amount="${n}" aria-label="Menge ${ftEscapeHTML(r.item.name)} in Gramm" enterkeyhint="done"> g</label>
        <div class="ft-list-kcal" data-photo-kcal="${n}">${r.now ? Math.round(r.now.kcal) : '–'} kcal</div>
        <button class="ft-photo-remove" type="button" data-photo-remove="${n}" aria-label="${ftEscapeHTML(r.item.name)} entfernen">${ftIconX()}</button>
      </div>`).join('');
    byId('ftPhotoRows').querySelectorAll('[data-photo-amount]').forEach(input => {
      input.onfocus = () => input.select();
      input.onkeydown = ev => { if (ev.key === 'Enter') input.blur(); };
      input.oninput = () => {
        const n = +input.dataset.photoAmount, grams = /^\d+$/.test(input.value.trim()) ? +input.value : 0;
        rows[n].now = grams > 0 ? ftPhotoScaleItem(rows[n].item, grams) : null;
        byId('ftPhotoRows').querySelector(`[data-photo-kcal="${n}"]`).textContent = `${rows[n].now ? Math.round(rows[n].now.kcal) : '–'} kcal`;
        if (rows[n].now) byId('ftPhotoRows').querySelector(`[data-photo-sub="${n}"]`).textContent = macros(rows[n].now);
        total();
      };
    });
    byId('ftPhotoRows').querySelectorAll('[data-photo-remove]').forEach(btn => {
      btn.onclick = () => { rows.splice(+btn.dataset.photoRemove, 1); draw(); };
    });
    byId('ftPhotoMicro').textContent = ftListMicroNote(rows.map(r => r.item));
    total();
  };
  byId('ftPhotoClose').onclick = ftCloseOverlay;
  save.onclick = () => { if (!valid()) return; save.disabled = true; ftAddFoodList(rows.map(r => r.now)); };
  draw();
}

// Koppeln, Verbrauch und Trennen. Aus den Einstellungen und beim ersten Tipp auf „Foto“.
async function ftOpenPhotoAccessSheet(afterPairing){
  const device = await ftPhotoLoadDevice();
  if (!device){
    ftOpenOverlay(ftPhotoSheetHTML('ftPhotoAccess', 'Handy koppeln', `
      <div class="ft-list-note">Fotos und Texte auswerten kostet jedes Mal ein paar Cent. Damit nur du das kannst, koppelst du dein Handy einmal mit einem Einmalcode. Den Code bekommst du von Claude im Projekt.</div>
      <div class="ft-list-note">Dazu gehen deine Texte und die Fotos, verkleinert und ohne Standort, an Cloudflare und den Anbieter von Claude. Die App und dein Server speichern sie nicht.</div>
      <label class="field-label" for="ftPhotoCode">Einmalcode</label>
      <input class="text-input" id="ftPhotoCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
      <button class="ft-btn-primary" id="ftPhotoPair" type="button">Koppeln</button>
      <div class="ft-list-error" id="ftPhotoError" role="alert"></div>`));
    const btn = document.getElementById('ftPhotoPair'), error = document.getElementById('ftPhotoError'), input = document.getElementById('ftPhotoCode');
    document.getElementById('ftPhotoClose').onclick = ftCloseOverlay;
    input.onkeydown = ev => { if (ev.key === 'Enter') btn.click(); };
    btn.onclick = async () => {
      if (!input.value.trim() || btn.disabled) return;
      btn.disabled = true;
      error.textContent = '';
      try{
        await ftPhotoPair(input.value);
        ftToast('Handy gekoppelt');
        if (btn.isConnected) (afterPairing || ftOpenPhotoAccessSheet)();
      }catch(e){
        error.textContent = e.message === 'storage' ? 'Dein Browser kann den Schlüssel nicht speichern.'
          : FT_PHOTO_ERRORS[e.message] || 'Das Koppeln hat nicht geklappt. Bitte versuch es später noch einmal.';
        btn.disabled = false;
      }
    };
    return;
  }
  ftOpenOverlay(ftPhotoSheetHTML('ftPhotoAccess', 'Mahlzeiten per Foto und Text', `
    <div class="ft-list-note">Dieses Handy ist gekoppelt.</div>
    <div class="ft-list-row"><div class="ft-list-name">Fotos heute</div><div class="ft-list-kcal" id="ftPhotoToday">…</div></div>
    <div class="ft-list-row"><div class="ft-list-name">Texte heute</div><div class="ft-list-kcal" id="ftPhotoTexts">…</div></div>
    <div class="ft-list-row"><div class="ft-list-name">Kosten diesen Monat</div><div class="ft-list-kcal" id="ftPhotoMonth">…</div></div>
    <div class="ft-list-error" id="ftPhotoError" role="alert"></div>
    <button class="ft-btn-ghost" id="ftPhotoUnpair" type="button">Handy trennen</button>`));
  document.getElementById('ftPhotoClose').onclick = ftCloseOverlay;
  const sheet = document.getElementById('ftPhotoAccess');
  document.getElementById('ftPhotoUnpair').onclick = async () => {
    if (!await appConfirm('Dieses Handy trennen? Zum erneuten Koppeln brauchst du einen neuen Code.', { ok: 'Trennen' })) return;
    try{ await ftPhotoCall('/unpair'); }
    catch(e){
      // Nur lokal zu löschen ließe das Gerät am Server freigeschaltet
      if (e.message !== 'not_paired'){ document.getElementById('ftPhotoError').textContent = ftPhotoErrorText(e.message); return; }
    }
    await ftPhotoForgetDevice();
    ftCloseOverlay();
    ftToast('Handy getrennt');
  };
  try{
    const { usage } = await ftPhotoCall('/status');
    if (!sheet.isConnected) return;
    const usd = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById('ftPhotoToday').textContent = `${usage.photosToday} von ${usage.photosPerDay}`;
    document.getElementById('ftPhotoTexts').textContent = `${usage.textsToday} von ${usage.textsPerDay}`;
    document.getElementById('ftPhotoMonth').textContent = `${usd(usage.monthUsd)} von ${usd(usage.monthLimitUsd)} $`;
  }catch(e){
    if (e.message === 'not_paired') await ftPhotoForgetDevice();
    if (!sheet.isConnected) return;
    ['ftPhotoToday', 'ftPhotoTexts', 'ftPhotoMonth'].forEach(id => { document.getElementById(id).textContent = '–'; });
    document.getElementById('ftPhotoError').textContent = e.message === 'offline' ? 'Keine Verbindung. Der Verbrauch lässt sich gerade nicht laden.' : ftPhotoErrorText(e.message);
  }
}
