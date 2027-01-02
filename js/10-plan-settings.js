/* ---------------------------------------------------
   PLAN EDITOR
--------------------------------------------------- */
let planSearchQuery = '';
let planGroupOpen = new Set();

// Lädt eine Bilddatei, skaliert sie auf max. 300px Kantenlänge herunter
// und liefert sie als komprimiertes JPEG-DataURL zurück (klein genug fürs Storage).
function downscaleImageFile(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
      img.onload = () => {
        const maxDim = 300;
        let { width, height } = img;
        if (width > height && width > maxDim){
          height = Math.round(height * (maxDim / width));
          width = maxDim;
        } else if (height > maxDim){
          width = Math.round(width * (maxDim / height));
          height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}


// Flache Übersichtszeile im Übungen-Editor: Bild + Name + Bearbeiten-Icon-Button, der das
// vollständige Detail-Popup öffnet (siehe openPlanRowEditPopup). Alle Detail-Felder (Sätze,
// Wdh/Zeit, Körperbereich, Muskelgruppe, Push/Pull/Legs, Haken etc.) leben jetzt nur noch im
// Popup — die Übersichtsliste bleibt dadurch kompakt, auch bei vielen Übungen pro Gruppe.
// Favorisierte Übungen (Übungen-Screen + Übungsbild-Popup, siehe renderPlanEditor()/
// openExerciseImagePopup()) — reine id-Liste in plan.favoriteExerciseIds, unabhängig von den
// Farb-Favoriten (favoriteAccentColors()) weiter oben.
function favoriteExerciseIds(){
  return Array.isArray(plan.favoriteExerciseIds) ? plan.favoriteExerciseIds : [];
}
function isExerciseFavorite(id){
  return favoriteExerciseIds().includes(id);
}
async function toggleExerciseFavorite(id){
  const favs = favoriteExerciseIds().slice();
  const idx = favs.indexOf(id);
  if (idx === -1) favs.push(id); else favs.splice(idx, 1);
  plan.favoriteExerciseIds = favs;
  await saveJSON('plan', plan);
}
// Entfernt eine Übung NICHT endgültig, sondern blendet sie nur aus dem aktiven Übungsplan
// (plan.exercises) aus und legt sie stattdessen in plan.removedExercises ab — von dort taucht
// sie im "Aus Vorlagen wählen"-Picker (siehe openExerciseLibraryPicker()) wieder auf und kann
// jederzeit erneut hinzugefügt werden, mit allen ursprünglichen Werten (inkl. eigenem Bild,
// falls vorhanden). Ein zusätzlich gesetzter Favoriten-Status wird dabei mit entfernt, da eine
// ausgeblendete Übung nicht mehr in der Favoriten-Liste auftauchen soll.
async function hideExerciseFromPlan(i){
  const [ex] = plan.exercises.splice(i, 1);
  if (!ex) return;
  if (isExerciseFavorite(ex.id)) await toggleExerciseFavorite(ex.id);
  if (!Array.isArray(plan.removedExercises)) plan.removedExercises = [];
  plan.removedExercises = plan.removedExercises.filter(r => r.id !== ex.id);
  plan.removedExercises.push(ex);
  await saveJSON('plan', plan);
}
// Stern-Icon als Inline-SVG statt Bilddatei — dadurch kann die Füllung exakt der frei wählbaren
// Akzentfarbe folgen (currentColor, gleiches Prinzip wie das Repeat-Icon bei "Nochmal
// trainieren"), was mit einem gefilterten Raster-Icon bei einer beliebigen Akzentfarbe nicht
// zuverlässig möglich wäre. Gefüllt = favorisiert, nur Umriss = nicht favorisiert.
function starIconSVG(filled){
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.63 22 9.24 16.5 14.14 18.18 21 12 17.27 5.82 21 7.5 14.14 2 9.24 8.91 8.63 12 2"></polygon></svg>`;
}
function renderExerciseRowHTML(ex, i){
  return `
    <div class="plan-row" data-i="${i}">
      <div class="plan-row-media">
        ${ex.imageData ? `<img class="plan-row-thumb" src="${ex.imageData}" alt="">` : `<span class="plan-row-thumb-fallback">${initials(ex.name)}</span>`}
      </div>
      <div class="plan-row-name">${exerciseNameHTML(ex.name)}</div>
      <button type="button" class="exercise-fav-btn" data-fav="${ex.id}" aria-label="${isExerciseFavorite(ex.id) ? 'Favorit entfernen' : 'Als Favorit markieren'}">${starIconSVG(isExerciseFavorite(ex.id))}</button>
      <button type="button" class="plan-row-edit-btn" data-edit="${i}" aria-label="Bearbeiten"><img src="${ICON_EDIT}" alt=""></button>
      <button type="button" class="plan-row-delete-btn" data-hide="${i}" aria-label="Übung ausblenden">✕</button>
    </div>
  `;
}

// Zerlegt die freie Muskelangabe („Latissimus (breiter Rückenmuskel), Bizeps unterstützend") in kurze
// Etiketten: { name, support }. Klammern, Hinweise nach „—" und Angaben zum Kabelzug stehen nur im
// vollen Text, der beim Antippen zum Bearbeiten erscheint.
function muscleTags(text){
  const short = [
    [/^ischiocrurale Muskulatur$/i, 'Hintere Oberschenkel'], [/Oberschenkelmuskulatur$/i, 'Oberschenkel'],
    [/^Rücken- und Beinmuskulatur$/i, 'Rücken und Beine'], [/Beinmuskulatur$/i, 'Beine'],
    [/Unterarmmuskulatur$/i, 'Unterarme'], [/Wadenmuskulatur$/i, 'Waden'], [/Bauchmuskulatur$/i, 'Bauchmuskeln'],
    [/Trapezmuskulatur$/i, 'Trapez'], [/^Herz-Kreislauf-System$/i, 'Herz-Kreislauf'], [/(Brust|Schulter|Gesäß)muskulatur$/i, '$1']
  ];
  const tags = [];
  String(text || '').replace(/\([^)]*\)/g, '').split(' — ')[0].split(',').forEach(part => {
    const support = /\s(unterstützend|stabilisierend)\s*$/i.test(part);
    const clean = part.replace(/\s(unterstützend|stabilisierend)\s*$/i, '').trim();
    if (!clean || /^Kabelzug /i.test(clean)) return;
    // „Trizeps und Schultern" sind zwei Muskeln, „Mittlerer und breiter Rückenmuskel" ist einer.
    const names = /^\S*(er|-) und /.test(clean) ? [clean] : clean.split(' und ');
    names.forEach(n => {
      const name = short.reduce((t, [re, to]) => t.replace(re, to), n.trim());
      if (name) tags.push({ name: name[0].toUpperCase() + name.slice(1), support });
    });
  });
  return tags;
}
function muscleTagsHTML(text){
  const tags = muscleTags(text);
  if (!tags.length) return `<span class="pe-mus-tag add">${esc(String(text || '').trim()) || '+ Muskeln'}</span>`;
  return tags.map(t => `<span class="pe-mus-tag${t.support ? ' support' : ''}">${esc(t.name)}</span>`).join('');
}

// Baut die vollständigen Detail-Felder einer Übung (bisher Teil von renderExerciseRowHTML) —
// wird jetzt innerhalb von openPlanRowEditPopup() ins Popup gerendert statt direkt in die Liste.
function renderExerciseEditFieldsHTML(ex, i){
  const isTime = ex.type === 'time';
  const isCardioEx = isTime && !!ex.cardioMachine;
  const num = (field, label, val, attrs) => `<label class="pe-num"><input type="number" inputmode="decimal" ${attrs || 'min="1"'} value="${val}" data-field="${field}"><span>${label}</span></label>`;
  const numsHTML = isCardioEx ? '' : isTime ? `
    <div class="pe-nums">
      ${num('sets', 'Sätze', ex.sets)}
      ${num('secondsMin', 'Sek. von', ex.secondsMin ?? 30)}
      ${num('secondsMax', 'Sek. bis', ex.secondsMax ?? 60)}
    </div>` : `
    <div class="pe-nums">
      ${num('sets', 'Sätze', ex.sets)}
      ${num('repsMin', 'Wdh von', ex.repsMin)}
      ${num('repsMax', 'Wdh bis', ex.repsMax)}
      ${num('weight', 'kg', ex.weight, 'min="0" step="0.5"')}
    </div>`;
  const row = (label, control) => `<label class="pe-row"><span>${label}</span>${control}</label>`;
  const sel = (attrs, opts) => `<select ${attrs}>${opts}</select>`;
  const opt = (v, t, on) => `<option value="${v}" ${on ? 'selected' : ''}>${t}</option>`;
  const toggle = (field, text) => `<label class="pe-toggle"><span>${text}</span><input type="checkbox" data-checkfield="${field}" ${ex[field] ? 'checked' : ''}></label>`;
  return `
    <div class="pe-top">
      <div class="pe-img-wrap">
        <label class="pe-img2" aria-label="${ex.imageData ? 'Bild ändern' : 'Bild hinzufügen'}">
          ${ex.imageData ? `<img src="${ex.imageData}" alt="">` : `<span>+</span>`}
          <input type="file" accept="image/*" data-imageupload="${i}" style="display:none;">
        </label>
        ${ex.imageData ? `<button type="button" class="pe-img-x" data-imageremove="${i}" aria-label="Bild entfernen">✕</button>` : ''}
      </div>
      <div class="pe-top-main">
        <textarea class="pe-name2" rows="1" data-field="name" aria-label="Übungsname">${esc(ex.name)}</textarea>
        <button type="button" class="pe-mus">${muscleTagsHTML(ex.muscles)}</button>
        <textarea class="pe-muscles2" rows="1" data-field="muscles" placeholder="Muskeln" aria-label="Muskeln">${esc(ex.muscles || '')}</textarea>
      </div>
    </div>
    ${numsHTML}
    <div class="pe-list">
      ${row('Muskelgruppe', sel('data-field="muscleGroup"', MUSCLE_GROUP_ORDER.map(g => opt(g, g, ex.muscleGroup === g)).join('')))}
      ${row('Körperbereich', sel('data-field="category"',
        opt('oberkoerper', 'Oberkörper', ex.category !== 'unterkoerper' && ex.category !== 'kardio') +
        opt('unterkoerper', 'Unterkörper', ex.category === 'unterkoerper') +
        opt('kardio', 'Kardio', ex.category === 'kardio')))}
      ${row('Push / Pull / Legs', sel('data-field="bodyPart"',
        opt('', '–', !ex.bodyPart) + opt('push', 'Push', ex.bodyPart === 'push') +
        opt('pull', 'Pull', ex.bodyPart === 'pull') + opt('legs', 'Legs', ex.bodyPart === 'legs')))}
      ${row('Erfassung', sel(`class="type-select" data-i="${i}"`, opt('reps', 'Wiederholungen', !isTime) + opt('time', 'Zeit', isTime)))}
      ${isTime ? row('Kardiogerät', sel('data-field="cardioMachine"',
        opt('', '–', !ex.cardioMachine) +
        Object.keys(CARDIO_MACHINES).map(key => opt(key, CARDIO_MACHINES[key].label, ex.cardioMachine === key)).join('') +
        customCardioMachines().map(m => opt(m.id, esc(m.label), ex.cardioMachine === m.id)).join('') +
        `<option value="__add_custom_cardio__">+ Eigenes Gerät…</option>`)) : ''}
    </div>
    ${!isTime ? `
    <div class="pe-list">
      ${toggle('assisted', 'Unterstützt')}
      ${toggle('bodyweightExercise', 'Eigenkörpergewicht')}
      ${ex.bodyweightExercise ? `
      ${row('Anteil Körpergewicht', `<span class="pe-unit"><input type="number" inputmode="decimal" min="1" max="100" step="5" value="${Math.round((ex.bodyWeightFactor != null ? ex.bodyWeightFactor : 1) * 100)}" data-field="bodyWeightFactorPercent">%</span>`)}
      ${row('Gerätegewicht', `<span class="pe-unit"><input type="number" inputmode="decimal" min="0" step="0.5" value="${ex.machineWeightKg || 0}" data-field="machineWeightKg">kg</span>`)}` : ''}
      ${toggle('unilateral', 'Einseitig / wechselseitig')}
      ${toggle('distanceOption', 'Strecke erfassbar')}
    </div>` : ''}
    <button type="button" class="plan-edit-remove" data-remove="${i}">Übung entfernen</button>
  `;
}

// Bewegte Übungsbilder fürs Bild-Popup: Standbild → Animation (animiertes WebP, quadratisch und
// freigestellt wie die Standbilder). Der Schlüssel ist der Bildpfad, nicht die Übungs-ID: Teilen sich
// mehrere Übungen ein Bild, bewegen sich alle, und ein selbst hochgeladenes Bild bleibt unberührt.
// Die Dateien stehen absichtlich nicht in der Vorab-Liste von sw.js (zu groß für alle auf einmal),
// sondern landen beim ersten Ansehen im Cache.
const EXERCISE_ANIMATIONS = {
  'assets/exercises/e2.webp': 'assets/exercises/anim/e2.webp'
};

// Tauscht das Standbild gegen die Animation, sobald sie fertig geladen ist. Ohne Netz bleibt das
// Standbild stehen. Antippen hält an bzw. spielt weiter; bei „Bewegung reduzieren“ startet sie erst so.
function wireExerciseAnimation(img, still){
  const src = EXERCISE_ANIMATIONS[still];
  if (!img || !src) return;
  let playing = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const show = () => { img.src = playing ? src : still; };
  const loader = new Image();
  loader.onload = () => {
    show();
    img.onclick = () => { playing = !playing; show(); };
  };
  loader.src = src;
}

// Zeigt das Bild einer Übung groß in einem Popup an, darunter ein Platzhalter für
// Übungs-Infos (Text wird später ergänzt). Wird sowohl vom Übungen-Editor (Klick auf das
// kleine Vorschaubild) als auch aus dem laufenden Training heraus (Klick auf das bereits
// aktive Kachelbild im Übungswechsler, siehe wireThumbDrag()) aufgerufen — beide Stellen
// übergeben einfach das jeweilige Übungsobjekt aus plan.exercises.
function openExerciseImagePopup(ex){
  if (!ex) return;
  const existing = document.getElementById('exerciseImagePopupOverlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'exerciseImagePopupOverlay';
  overlay.innerHTML = `
    <div class="add-exercise-modal" style="max-height:88vh;">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">${exerciseNameHTML(ex.name)}</div>
        <div class="add-exercise-modal-header-icons">
          <button type="button" class="exercise-fav-btn" id="exerciseImagePopupFav" aria-label="${isExerciseFavorite(ex.id) ? 'Favorit entfernen' : 'Als Favorit markieren'}">${starIconSVG(isExerciseFavorite(ex.id))}</button>
          <button class="add-exercise-modal-close" id="exerciseImagePopupClose" aria-label="Schließen">✕</button>
        </div>
      </div>
      <div class="new-exercise-modal-body">
        ${ex.imageData
          ? `<img class="exercise-image-popup-img" src="${ex.imageData}" alt="">`
          : `<div class="exercise-image-popup-placeholder">${initials(ex.name)}</div>`}
        <div class="exercise-image-popup-info">${exerciseInfoHTML(ex)}</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  wireExerciseAnimation(overlay.querySelector('.exercise-image-popup-img'), ex.imageData);
  pushOverlayState(remove);

  function remove(){ const el = document.getElementById('exerciseImagePopupOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  document.getElementById('exerciseImagePopupClose').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  document.getElementById('exerciseImagePopupFav').onclick = async () => {
    await toggleExerciseFavorite(ex.id);
    const btn = document.getElementById('exerciseImagePopupFav');
    const nowFav = isExerciseFavorite(ex.id);
    btn.innerHTML = starIconSVG(nowFav);
    btn.setAttribute('aria-label', nowFav ? 'Favorit entfernen' : 'Als Favorit markieren');
  };
}

// Lange zusammengesetzte Namen („Klimmzugmaschine") sind auf schmalen Handys breiter als das
// Namensfeld und würden mitten im Wort umbrechen. Deshalb die Schrift gerade so weit verkleinern,
// dass das längste Wort in eine Zeile passt (höchstens bis FIT_WORD_MIN_PX, danach trennt der Browser).
const FIT_WORD_MIN_PX = 14;
function fitLongestWord(el){
  el.style.fontSize = '';
  const cs = getComputedStyle(el);
  const base = parseFloat(cs.fontSize);
  const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1;
  if (!(room > 0)) return;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `${cs.fontWeight} ${base}px ${cs.fontFamily}`;
  // Umbrechen darf der Browser an Leerzeichen und nach Bindestrichen.
  const widest = Math.max(0, ...(el.value.match(/[^\s-]+-?/g) || []).map(w => ctx.measureText(w).width));
  if (widest <= room) return;
  el.style.fontSize = Math.max(FIT_WORD_MIN_PX, Math.floor(base * room / widest * 4) / 4) + 'px';
}

// Öffnet das Bearbeiten-Popup für eine einzelne Übung im Übungen-Editor (renderPlanEditor) —
// exakt im selben Popup-Stil wie z. B. openModeSettingsPrompt(). onSaved wird nach dem
// Schließen aufgerufen, damit der aufrufende Screen die Liste neu rendert (z. B. bei
// geändertem Namen/Muskelgruppe oder nach "Übung entfernen").
function openPlanRowEditPopup(i, onSaved){
  const existing = document.getElementById('planRowEditOverlay');
  if (existing) existing.remove();

  const ex = plan.exercises[i];
  if (!ex) return;

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'planRowEditOverlay';
  overlay.innerHTML = `
    <div class="add-exercise-modal" style="max-height:88vh;">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">Übung bearbeiten</div>
        <button class="add-exercise-modal-close" id="planRowEditClose" aria-label="Schließen">✕</button>
      </div>
      <div class="new-exercise-modal-body plan-edit-modal-body" id="planRowEditBody">
        ${renderExerciseEditFieldsHTML(ex, i)}
      </div>
      <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none;">
        <button class="btn btn-primary" id="planRowEditDone" style="flex:1;">Fertig</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  pushOverlayState(remove);

  function remove(){ const el = document.getElementById('planRowEditOverlay'); if (el) el.remove(); }
  // Ohne eigenen Speichern-Knopf in der Übungsliste: Änderungen werden beim Schließen sofort gesichert.
  const close = () => { popOverlayStateIfOpen(); remove(); saveJSON('plan', plan); if (onSaved) onSaved(); };

  function collectInto(){
    const textFields = new Set(['name', 'category', 'muscles', 'muscleGroup', 'bodyPart', 'cardioMachine']);
    const body = document.getElementById('planRowEditBody');
    if (!body) return;
    body.querySelectorAll('[data-field]').forEach(input => {
      const field = input.dataset.field;
      // Sonderfall: "Anteil Körpergewicht (%)" ist ein reines UI-Feld (0-100), das intern als
      // Bruchzahl (0-1) unter bodyWeightFactor gespeichert wird, siehe effectiveSetWeight().
      if (field === 'bodyWeightFactorPercent'){
        const pct = Number(input.value);
        plan.exercises[i].bodyWeightFactor = isFinite(pct) && pct > 0 ? pct / 100 : 1;
        return;
      }
      plan.exercises[i][field] = textFields.has(field) ? input.value : Number(input.value);
    });
    body.querySelectorAll('[data-checkfield]').forEach(input => {
      plan.exercises[i][input.dataset.checkfield] = input.checked;
    });
  }

  function rerenderFields(){
    collectInto();
    const body = document.getElementById('planRowEditBody');
    body.innerHTML = renderExerciseEditFieldsHTML(plan.exercises[i], i);
    wireFields();
  }

  function wireFields(){
    const body = document.getElementById('planRowEditBody');
    body.querySelectorAll('.pe-name2, .pe-muscles2').forEach(el => {
      const isName = el.classList.contains('pe-name2');
      const fit = () => { if (isName) fitLongestWord(el); el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
      el.oninput = () => { if (/\n/.test(el.value)) el.value = el.value.replace(/\n/g, ' '); fit(); };
      el.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); el.blur(); } };
      requestAnimationFrame(fit); setTimeout(fit, 120);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    });
    // Muskel-Etiketten (Stil „Weich"): Antippen zeigt den vollen Text zum Bearbeiten, danach wieder Etiketten.
    const musBtn = body.querySelector('.pe-mus'), musText = body.querySelector('.pe-muscles2');
    musBtn.onclick = () => {
      musBtn.parentElement.classList.add('mus-edit');
      musText.oninput();
      musText.focus();
      musText.setSelectionRange(musText.value.length, musText.value.length);
    };
    musText.onblur = () => {
      musBtn.innerHTML = muscleTagsHTML(musText.value);
      musBtn.parentElement.classList.remove('mus-edit');
    };
    const typeSelect = body.querySelector('.type-select');
    if (typeSelect) typeSelect.onchange = () => {
      collectInto();
      plan.exercises[i].type = typeSelect.value;
      if (typeSelect.value === 'time'){
        if (plan.exercises[i].secondsMin == null) plan.exercises[i].secondsMin = 30;
        if (plan.exercises[i].secondsMax == null) plan.exercises[i].secondsMax = 60;
      } else {
        if (plan.exercises[i].repsMin == null) plan.exercises[i].repsMin = 8;
        if (plan.exercises[i].repsMax == null) plan.exercises[i].repsMax = 12;
        if (plan.exercises[i].weight == null) plan.exercises[i].weight = 0;
      }
      rerenderFields();
    };
    // Checkbox "Eigenkörpergewicht" schaltet das zusätzliche "Anteil Körpergewicht (%)"-Feld
    // live ein/aus, ohne das Popup neu öffnen zu müssen.
    const bodyweightCheckbox = body.querySelector('[data-checkfield="bodyweightExercise"]');
    if (bodyweightCheckbox) bodyweightCheckbox.onchange = () => {
      collectInto();
      rerenderFields();
    };
    // "+ Eigenes Gerät hinzufügen…" ist als letzte <option> ins Kardiogerät-Auswahlfeld
    // eingehängt (siehe renderExerciseEditFieldsHTML() oben) statt als eigener Button, damit
    // die Auswahl bei einer einzelnen bereits bestehenden Übung ein einziges kompaktes
    // Dropdown bleibt. Der Sentinel-Wert __add_custom_cardio__ darf NIE in plan.exercises
    // landen (auch nicht kurzzeitig) — das Auswahlfeld wird deshalb VOR collectInto() sofort
    // auf seinen vorherigen Wert zurückgesetzt; bricht der Nutzer den Prompt ab, bleibt es
    // genau dort stehen, ohne dass irgendwas Ungültiges gespeichert wurde.
    const cardioMachineSelect = body.querySelector('[data-field="cardioMachine"]');
    if (cardioMachineSelect) cardioMachineSelect.onchange = () => {
      if (cardioMachineSelect.value === '__add_custom_cardio__'){
        cardioMachineSelect.value = plan.exercises[i].cardioMachine || '';
        collectInto();
        openAddCustomCardioMachinePrompt((newMachine) => {
          plan.exercises[i].cardioMachine = newMachine.id;
          rerenderFields();
        });
      }
    };
    const imageInput = body.querySelector('[data-imageupload]');
    if (imageInput) imageInput.onchange = async () => {
      const file = imageInput.files && imageInput.files[0];
      if (!file) return;
      collectInto();
      try{
        const dataUrl = await downscaleImageFile(file);
        plan.exercises[i].imageData = dataUrl;
        rerenderFields();
      }catch(err){
        appNotice('Bild konnte nicht verarbeitet werden', err.message);
      }
    };
    const imageRemoveBtn = body.querySelector('[data-imageremove]');
    if (imageRemoveBtn) imageRemoveBtn.onclick = () => {
      collectInto();
      delete plan.exercises[i].imageData;
      rerenderFields();
    };
    const removeBtn = body.querySelector('[data-remove]');
    if (removeBtn) removeBtn.onclick = () => {
      plan.exercises.splice(i, 1);
      close();
    };
  }

  wireFields();

  document.getElementById('planRowEditClose').onclick = () => { collectInto(); close(); };
  document.getElementById('planRowEditDone').onclick = () => { collectInto(); close(); };
  overlay.onclick = (ev) => { if (ev.target === overlay){ collectInto(); close(); } };
}

// Verkabelt das freie Farbfeld (Sättigung × Helligkeit bei wählbarem Farbton) und den
// Öffnet das "Eigene Farbe wählen"-Popup: Farbfeld (Sättigung × Helligkeit) + Hue-Streifen,
// eine Live-Vorschau samt Hex-Code, und explizite Abbrechen-/Speichern-Buttons statt der
// Farbe sofort bei jeder Fingerbewegung dauerhaft zu übernehmen. Während des Ziehens wird
// --accent nur TEMPORÄR fürs Vorschau-Gefühl gesetzt (damit man den Effekt in der übrigen
// UI schon sieht), aber erst "Speichern" schreibt sie wirklich in plan.accentColorId/
// accentCustomHex; "Abbrechen" oder Wegtippen stellt die vorherige Akzentfarbe wieder her.
// tileMode: optional — wenn gesetzt, bearbeitet dieses Popup die Rahmenfarbe der jeweiligen
// Trainings-Kachel (plan.modeSettings[tileMode].tileColorId/-Hex, siehe openModeSettingsPrompt())
// statt des globalen App-Akzents. Die Live-Vorschau setzt in diesem Fall bewusst NICHT die
// globale CSS-Variable --accent (das würde die ganze App umfärben) — die kleine
// Vorschau-Kachel im Popup selbst reicht als Rückmeldung beim Ziehen/Eintippen.
// ftMode ('accent'|'bg'|null) macht diesen Picker zusätzlich vom Essenstracker-eigenen
// Design-Akkordeon nutzbar (ftOpenSettingsSheet(), 15b-food-day.js) — schreibt dann in
// ftThemeOverride statt in plan und wendet ftApplyTheme() statt applyTheme() an. isBg bleibt
// bei ftMode==='bg' ebenfalls true (identische Grundlogik wie beim allgemeinen Hintergrund-
// Picker), daher werden isFtAccent/isFtBg als eigene Flags GENAU an den Stellen abgefragt, wo
// sich Lese-/Schreibziel unterscheiden — überall sonst (Drag-Handling, Hex-Eingabe, Favoriten-
// Stern) ist der Code komplett identisch und bleibt unverändert.
function openAccentColorPickerPrompt(tileMode, muscleGroup, onGlobalSave, bgMode, ftMode){
  const existing = document.getElementById('accentColorOverlay');
  if (existing) existing.remove();

  const isTile = !!tileMode;
  const isMuscleGroup = !!muscleGroup;
  const isFtAccent = ftMode === 'accent';
  const isFtBg = ftMode === 'bg';
  const isBg = !!bgMode || isFtBg;
  // previousBg: null bedeutet "kein eigener Hintergrund gesetzt" (Theme-Standard) — muss von
  // einer tatsächlich gewählten Farbe unterschieden werden, damit "Abbrechen" korrekt entweder
  // die vorherige eigene Farbe ODER wieder den Theme-Standard herstellt statt fälschlich Gelb.
  const previousBg = isFtBg ? ftCurrentBgColor() : isBg ? currentBgColor() : null;
  const previousAccent = isMuscleGroup ? { hex: muscleGroupColor(muscleGroup) }
    : isTile ? (currentTileColor(tileMode) || ACCENT_COLORS[0])
    : isBg ? (previousBg || { hex: cssVar('--bg') })
    : isFtAccent ? ftCurrentAccentColor()
    : currentAccentColor();
  let { h, s, v } = hexToHsv(previousAccent.hex);

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay';
  overlay.id = 'accentColorOverlay';
  overlay.innerHTML = `
    <div class="accent-picker-sheet">
      <div class="accent-picker-preview-row">
        <div class="accent-picker-preview" id="accentPickerPreview"></div>
        <input type="text" class="accent-picker-hex-input" id="accentPickerHexInput" maxlength="7" spellcheck="false" autocapitalize="off">
        <button class="accent-picker-fav-btn" id="accentPickerFavBtn" aria-label="Als Favorit speichern" type="button">
          <span class="accent-picker-fav-star"></span>
        </button>
      </div>
      <div class="accent-palette-field" id="accentPaletteField">
        <div class="accent-palette-cursor" id="accentPaletteCursor"></div>
      </div>
      <div class="accent-hue-slider" id="accentHueSlider">
        <div class="accent-hue-cursor" id="accentHueCursor"></div>
      </div>
      <div class="add-exercise-modal-header" style="border-top:none; padding:16px 0 0; gap:10px;">
        <button class="btn btn-ghost" id="accentPickerCancel" style="flex:1;">Abbrechen</button>
        <button class="btn btn-primary" id="accentPickerSave" style="flex:1;">Speichern</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  // Bei einer Kachel-Rahmenfarbe liegt bereits ein History-Eintrag vom Kategorie-Popup vor
  // (das dahinter im DOM stehen bleibt) — hier wird dessen Zurück-Handler einfach ersetzt statt
  // einen weiteren Eintrag zu pushen, sonst geriete der Zurück-Stack aus dem Gleichgewicht.
  // cancelFromBack statt cancel: der globale popstate-Handler ruft die registrierte Funktion
  // ohne Argumente auf — cancel() muss aber wissen, ob der History-Eintrag bereits von der
  // Zurück-Taste verbraucht wurde (dann darf es weder selbst zurücknavigieren noch den
  // Eintrag wiederverwenden). Siehe Kommentar an cancel().
  const cancelFromBack = () => cancel(true);
  if (isTile || isMuscleGroup){
    if (overlayCloseStack.length) overlayCloseStack[overlayCloseStack.length - 1] = cancelFromBack;
    else overlayCloseStack.push(cancelFromBack);
  }
  else pushOverlayState(cancelFromBack);

  const field = document.getElementById('accentPaletteField');
  const cursor = document.getElementById('accentPaletteCursor');
  const hueSlider = document.getElementById('accentHueSlider');
  const hueCursor = document.getElementById('accentHueCursor');
  const preview = document.getElementById('accentPickerPreview');
  const hexInput = document.getElementById('accentPickerHexInput');
  const favBtn = document.getElementById('accentPickerFavBtn');

  // true, solange die Änderung von der Palette/dem Hue-Slider kommt (dann muss das
  // Hex-Feld nur mitgeschrieben werden) — verhindert einen Rückkopplungs-Loop mit der
  // Hex-Eingabe, die ihrerseits h/s/v neu berechnet und updateVisuals() erneut aufruft.
  function updateVisuals(skipHexInput){
    const hex = hsvToHex(h, s, v);
    field.style.setProperty('--hue-hex', hsvToHex(h, 100, 100));
    hueCursor.style.setProperty('--hue-hex', hsvToHex(h, 100, 100));
    const fw = field.clientWidth, fh = field.clientHeight;
    cursor.style.left = `${(s / 100) * fw}px`;
    cursor.style.top = `${(1 - v / 100) * fh}px`;
    const hw = hueSlider.clientWidth;
    hueCursor.style.left = `${(h / 360) * hw}px`;
    preview.style.background = hex;
    if (!skipHexInput) hexInput.value = hex.toUpperCase();
    favBtn.classList.toggle('active', favoriteAccentColors().includes(hex));
    // Live-Vorschau: --accent/--bg nur im Dokument gesetzt, noch nicht gespeichert (nur beim
    // globalen Akzent bzw. der Hintergrundfarbe — bei einer Kachel-Rahmenfarbe oder
    // Muskelgruppen-Farbe bleibt die App-Vorschau unverändert).
    if (isBg){
      document.documentElement.style.setProperty('--bg', hex);
    } else if (!isTile && !isMuscleGroup){
      if (isSoftStyle()) applySoftAccent(hex, isFtAccent ? ftCurrentThemeMode() : currentThemeMode());
      else {
        document.documentElement.style.setProperty('--accent', hex);
        document.documentElement.style.setProperty('--accent-contrast', isFtAccent ? ftContrastTextColor(hex) : contrastTextColor(hex));
      }
    }
  }
  updateVisuals();

  function bindDrag(el, onMove){
    let dragging = false;
    const start = (ev) => { dragging = true; onMove(ev); ev.preventDefault(); };
    const move = (ev) => { if (dragging) onMove(ev); };
    const end = () => { dragging = false; };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
  }
  bindDrag(field, (ev) => {
    const rect = field.getBoundingClientRect();
    const t = ev.touches ? ev.touches[0] : ev;
    const x = Math.max(0, Math.min(rect.width, t.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, t.clientY - rect.top));
    s = (x / rect.width) * 100;
    v = 100 - (y / rect.height) * 100;
    updateVisuals();
  });
  bindDrag(hueSlider, (ev) => {
    const rect = hueSlider.getBoundingClientRect();
    const t = ev.touches ? ev.touches[0] : ev;
    const x = Math.max(0, Math.min(rect.width, t.clientX - rect.left));
    h = (x / rect.width) * 360;
    updateVisuals();
  });

  // Direkte Hex-Eingabe: bei jeder gültigen 6-stelligen Hex-Farbe (mit oder ohne führendes
  // #) wird sofort h/s/v neu berechnet und die Palette/der Slider springen mit — bei
  // ungültiger/unvollständiger Eingabe (z. B. während des Tippens) passiert einfach nichts,
  // bis wieder ein gültiger Wert dasteht.
  const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
  hexInput.oninput = () => {
    let val = hexInput.value.trim();
    if (!val.startsWith('#')) val = '#' + val;
    if (HEX_RE.test(val)){
      ({ h, s, v } = hexToHsv(val));
      updateVisuals(true); // Hex-Feld nicht überschreiben, während die Person noch tippt
    }
  };
  hexInput.onblur = () => updateVisuals(); // beim Verlassen des Felds sauber normalisieren (z. B. Großschreibung, führendes #)

  favBtn.onclick = async () => {
    const hex = hsvToHex(h, s, v);
    const favs = favoriteAccentColors();
    if (favs.includes(hex)){
      plan.favoriteAccentColors = favs.filter(x => x !== hex);
    } else {
      plan.favoriteAccentColors = [...favs, hex];
    }
    await saveJSON('plan', plan);
    if (navigator.vibrate) navigator.vibrate(10);
    updateVisuals();
  };

  function removeOverlay(){
    const el = document.getElementById('accentColorOverlay');
    if (el) el.remove();
  }
  // BUGFIX: Bei einer Kachel-Rahmenfarbe/Muskelgruppenfarbe pusht dieser Picker oben KEINEN
  // eigenen History-Eintrag (er ersetzt nur den obersten Zurück-Handler) — dann darf er beim
  // Schließen auch keinen verbrauchen. Das frühere, bedingungslose popOverlayStateIfOpen()
  // löste ein history.back() aus, während im selben Durchlauf das darunterliegende
  // Kategorie-Popup per pushOverlayState() sofort wieder einen Eintrag pushte. Das back()
  // wird aber erst asynchron verarbeitet und traf dann auf den frisch gepushten Eintrag:
  // overlayCloseStack und History-Tiefe liefen auseinander, overlaySelfClosingCount blieb
  // stehen und schluckte den nächsten echten Zurück-Tap (toter Pfeil im Kachel-Menü), und
  // der aktuelle History-Eintrag blieb ein '__overlay__'-Marker — weshalb ein Aktualisieren
  // der Seite über renderViewByState() auf der Startseite landete ("App startet neu").
  // fromBack === true: Aufruf kommt vom popstate-Handler, der Eintrag ist bereits weg.
  function cancel(fromBack){
    if (!fromBack && !isTile && !isMuscleGroup) popOverlayStateIfOpen();
    removeOverlay();
    if (isFtBg || isFtAccent){
      // Essenstracker-eigenes Farbschema: ftThemeOverride wurde noch nicht verändert (erst
      // im Save-Handler unten), ftApplyTheme() stellt also einfach wieder exakt den Zustand
      // vor dem Öffnen des Farbwählers her — inkl. korrekt abgeleiteter Oberflächenfarben,
      // falls previousBg gesetzt war (die manuelle Teil-Rücksetzung im allgemeinen Zweig
      // unten deckt das für den Hintergrund bewusst nicht ab, siehe deren Kommentar).
      ftApplyTheme();
    } else if (isBg){
      // war vorher kein eigener Hintergrund gesetzt, Override wieder entfernen statt eine
      // Farbe zu erzwingen, sonst käme fälschlich der Startwert der Vorschau zum Tragen.
      if (previousBg) document.documentElement.style.setProperty('--bg', previousBg.hex);
      else document.documentElement.style.removeProperty('--bg');
    } else if (!isTile && !isMuscleGroup){
      applyTheme(); // Vorschau zurücksetzen
    }
    // Vorhandenen History-Eintrag wiederverwenden statt einen zweiten zu pushen — außer der
    // Eintrag wurde gerade von der Zurück-Taste verbraucht (fromBack), dann wird neu gepusht.
    if (isTile) openModeSettingsPrompt(tileMode, !fromBack); // zurück zum Kategorie-Popup
    if (isMuscleGroup) openMuscleGroupColorPicker(muscleGroup, !fromBack); // zurück zum Swatch-Grid-Popup
  }
  document.getElementById('accentPickerCancel').onclick = cancel;
  document.getElementById('accentPickerSave').onclick = async () => {
    if (isMuscleGroup){
      if (!plan.muscleGroupColors) plan.muscleGroupColors = {};
      plan.muscleGroupColors[muscleGroup] = hsvToHex(h, s, v);
      await saveJSON('plan', plan);
      popOverlayStateIfOpen();
      removeOverlay();
      const swatchOverlay = document.getElementById('muscleGroupColorOverlay');
      if (swatchOverlay) swatchOverlay.remove();
      renderMuscleBalance();
      return;
    }
    if (isTile){
      if (!plan.modeSettings) plan.modeSettings = {};
      if (!plan.modeSettings[tileMode]) plan.modeSettings[tileMode] = {};
      plan.modeSettings[tileMode].tileColorId = 'custom';
      plan.modeSettings[tileMode].tileColorHex = hsvToHex(h, s, v);
      await saveJSON('plan', plan);
      // Kein popOverlayStateIfOpen(): dieser Picker hat für eine Kachelfarbe nie einen eigenen
      // History-Eintrag gepusht (siehe cancel() oben). Der noch offene Eintrag des
      // Kategorie-Popups wird stattdessen unten von openModeSettingsPrompt(..., true)
      // wiederverwendet.
      removeOverlay();
      // Das Kategorie-Popup dahinter wurde nie entfernt (nur überdeckt) — jetzt mit aufräumen,
      // sonst bliebe es unsichtbar im DOM hängen; danach frisch (mit der neuen Farbe) wieder
      // geöffnet statt komplett zur Kachel-Übersicht zu springen (gleiches Rücksprung-Muster
      // wie bei cancel() oben).
      const modeOverlay = document.getElementById('modeSettingsOverlay');
      if (modeOverlay) modeOverlay.remove();
      renderStartSelect();
      openModeSettingsPrompt(tileMode, true);
      return;
    }
    if (isFtBg){
      ftThemeOverride.bgColorId = 'custom';
      ftThemeOverride.bgCustomHex = hsvToHex(h, s, v);
      await ftSave('themeOverride', ftThemeOverride);
      ftApplyTheme();
      popOverlayStateIfOpen();
      removeOverlay();
      ftBgPickerOpen = true;
      ftOpenSettingsSheet();
      return;
    }
    if (isBg){
      plan.bgColorId = 'custom';
      plan.bgCustomHex = hsvToHex(h, s, v);
      await saveJSON('plan', plan);
      applyTheme();
      popOverlayStateIfOpen();
      removeOverlay();
      bgPickerOpen = true;
      renderSettings();
      return;
    }
    if (isFtAccent){
      ftThemeOverride.accentColorId = 'custom';
      ftThemeOverride.accentCustomHex = hsvToHex(h, s, v);
      await ftSave('themeOverride', ftThemeOverride);
      ftApplyTheme();
      popOverlayStateIfOpen();
      removeOverlay();
      ftAccentPickerOpen = true;
      ftOpenSettingsSheet();
      return;
    }
    const accentKeys = accentPlanKeys();
    plan[accentKeys.id] = 'custom';
    plan[accentKeys.hex] = hsvToHex(h, s, v);
    await saveJSON('plan', plan);
    applyTheme();
    popOverlayStateIfOpen();
    removeOverlay();
    // Wurde dieser Picker NICHT von den echten Einstellungen aus geöffnet (z. B. vom
    // kompakten Akzentfarben-Popup auf der Startseite, siehe openQuickAppearancePrompt()),
    // ruft onGlobalSave() den passenden Rücksprung auf — sonst würde man nach dem Speichern
    // immer in den Einstellungen landen, egal woher man kam.
    if (onGlobalSave){
      onGlobalSave();
    } else {
      accentPickerOpen = true;
      renderSettings();
    }
  };
  overlay.onclick = (ev) => { if (ev.target === overlay) cancel(); };
}

// Verkabelt alle Swatches im Akzentfarben-Grid: normaler Tap wählt die Farbe (wie bisher),
// Long-Press auf einen FAVORITEN-Swatch (data-favorite="1", also über den Stern im
// Farbwähler-Popup hinzugefügte eigene Töne — die feste ACCENT_COLORS-Palette lässt sich
// nicht entfernen) fragt nach und entfernt ihn aus plan.favoriteAccentColors. Ein Long-Press,
// der als Entfernen gewertet wurde, unterdrückt den nachfolgenden Klick (wie beim
// History-Kontextmenü-Muster, siehe wireHistoryLongPress).
function wireAccentSwatchInteractions(){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  app.querySelectorAll('.accent-swatch[data-accent-id]').forEach(btn => {
    let pressTimer = null;
    let startX = 0, startY = 0, longPressFired = false;
    const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };
    const isFavorite = btn.dataset.favorite === '1';

    btn.onclick = async () => {
      if (longPressFired){ longPressFired = false; return; }
      plan[accentPlanKeys().id] = btn.dataset.accentId;
      await saveJSON('plan', plan);
      applyTheme();
      accentPickerOpen = true; // Menü bleibt nach der Auswahl offen, statt sich zu schließen
      renderSettings();
    };

    if (!isFavorite) return; // nur Favoriten sind entfernbar per Long-Press

    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    btn.addEventListener('touchstart', (ev) => {
      longPressFired = false;
      const t = ev.touches[0];
      startX = t.clientX; startY = t.clientY;
      pressTimer = setTimeout(async () => {
        longPressFired = true;
        if (navigator.vibrate) navigator.vibrate(15);
        if (!await appConfirm('Diesen Favoriten entfernen?', { ok: 'Entfernen' })) { longPressFired = false; return; }
        removeFavoriteAccent(btn.dataset.accentHex, btn.dataset.accentId);
        await saveJSON('plan', plan);
        applyTheme();
        accentPickerOpen = true;
        renderSettings();
      }, LONG_PRESS_MS);
    }, { passive: true });
    btn.addEventListener('touchmove', (ev) => {
      const t = ev.touches[0];
      if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancel();
    }, { passive: true });
    btn.addEventListener('touchend', cancel);
    btn.addEventListener('touchcancel', cancel);
  });
}

// Verkabelt die Swatches im Hintergrundfarben-Grid — gleiches Muster wie
// wireAccentSwatchInteractions(), nur auf plan.bgColorId statt plan.accentColorId und mit
// zusätzlichem "Standard"-Swatch (data-bg-id="default", ohne data-bg-hex), der den eigenen
// Hintergrund wieder entfernt und zum normalen Hell-/Dunkelmodus-Standard zurückkehrt.
function wireBgSwatchInteractions(){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  app.querySelectorAll('.accent-swatch[data-bg-id]').forEach(btn => {
    let pressTimer = null;
    let startX = 0, startY = 0, longPressFired = false;
    const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };
    const isFavorite = btn.dataset.favorite === '1';

    btn.onclick = async () => {
      if (longPressFired){ longPressFired = false; return; }
      plan.bgColorId = btn.dataset.bgId;
      await saveJSON('plan', plan);
      applyTheme();
      bgPickerOpen = true; // Menü bleibt nach der Auswahl offen, statt sich zu schließen
      renderSettings();
    };

    if (!isFavorite) return; // nur Favoriten sind entfernbar per Long-Press

    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    btn.addEventListener('touchstart', (ev) => {
      longPressFired = false;
      const t = ev.touches[0];
      startX = t.clientX; startY = t.clientY;
      pressTimer = setTimeout(async () => {
        longPressFired = true;
        if (navigator.vibrate) navigator.vibrate(15);
        if (!await appConfirm('Diesen Favoriten entfernen?', { ok: 'Entfernen' })) { longPressFired = false; return; }
        plan.favoriteAccentColors = favoriteAccentColors().filter(h => h !== btn.dataset.bgHex);
        if (plan.bgColorId === btn.dataset.bgId) plan.bgColorId = 'default';
        await saveJSON('plan', plan);
        applyTheme();
        bgPickerOpen = true;
        renderSettings();
      }, LONG_PRESS_MS);
    }, { passive: true });
    btn.addEventListener('touchmove', (ev) => {
      const t = ev.touches[0];
      if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancel();
    }, { passive: true });
    btn.addEventListener('touchend', cancel);
    btn.addEventListener('touchcancel', cancel);
  });
}

// Baut den Kopf + Körper eines aufklappbaren Einstellungs-Abschnitts (Akkordeon), im selben
// visuellen Stil wie das Muskelgruppen-Akkordeon im Übungen-Tab (.muscle-group-header /
// .muscle-group-body). "key" identifiziert den Abschnitt in settingsSectionOpen, "badge" ist
// ein optionaler kurzer Status-Text rechts neben dem Titel (z. B. "An"/"Aus"), "words" sind
// zusätzliche Suchwörter (siehe settingsApplySearch()).
function settingsAccordionSection(key, title, hint, words, bodyHTML, badge){
  const isOpen = settingsSectionOpen.has(key);
  return `
    <div class="muscle-group" data-set-words="${esc(words)}">
      <button class="muscle-group-header" data-settingsgroup="${key}" type="button" aria-expanded="${isOpen}">
        ${settingsTextHTML(title, hint)}
        <span class="mg-meta">${badge ? `<span>${esc(badge)}</span>` : ''}<span class="mg-arrow${isOpen ? ' open' : ''}">${isOpen ? '▾' : '▸'}</span></span>
      </button>
      <div class="muscle-group-body" style="display:${isOpen ? 'block' : 'none'}">
        ${bodyHTML}
      </div>
    </div>
  `;
}
// Titel mit einer kurzen Erklärung darunter, für jede Zeile der Einstellungen gleich.
function settingsTextHTML(title, hint){
  return `<span class="set-text"><span class="mg-name">${title}</span>${hint ? `<span class="set-hint">${hint}</span>` : ''}</span>`;
}
function settingsRowHTML(title, hint, words, controlHTML){
  return `
    <div class="muscle-group-header settings-static-row" data-set-words="${esc(words)}">
      ${settingsTextHTML(title, hint)}
      ${controlHTML}
    </div>`;
}
function settingsSwitchHTML(id, label, on){
  return `<button class="toggle-switch ${on ? 'on' : ''}" id="${id}" type="button" role="switch" aria-checked="${!!on}" aria-label="${label}"><span class="toggle-knob"></span></button>`;
}
function settingsToggleHTML(id, title, hint, words, on){
  return settingsRowHTML(title, hint, words, settingsSwitchHTML(id, title, on));
}

/* ---------------------------------------------------
   Aufbau der Einstellungen
   ---------------------------------------------------
   Die Übersicht zeigt nur Suche und Bereiche, jeder Bereich ist eine eigene Unterseite
   (View 'settings' mit params.section). Gerendert werden IMMER alle Bereiche, sichtbar ist nur
   der gewählte: So findet die Suche jede Zeile, und ein Treffer ist die echte, sofort
   bedienbare Einstellung statt nur ein Verweis dorthin.
   Neue Einstellung: Zeile im passenden .set-page in renderSettings() ergänzen und Suchwörter
   mitgeben, unter denen man sie sonst noch vermuten würde.
--------------------------------------------------- */
let settingsPage = null;   // Schlüssel des offenen Bereichs, null = Übersicht
let settingsQuery = '';    // Suchtext auf der Übersicht
const SETTINGS_PAGES = [
  ['design', 'Design und Startseite'],
  ['training', 'Training'],
  ['pause', 'Pause und Bildschirm'],
  ['essen', 'Essen'],
  ['statistik', 'Statistik'],
  ['koerper', 'Körperdaten'],
  ['daten', 'Daten und Hilfe'],
];
function goSettingsPage(key){
  pushView('settings', { section: key });
  settingsPage = key;
  renderSettings();
}
// Öffnet einen Abschnitt der Essenstracker-Einstellungen (ftOpenSettingsSheet(), 15b-food-day.js).
// Deren Speichern-Knöpfe zeichnen den Essenstracker neu, deshalb liegt er als Seite darunter;
// Zurück führt wieder in die Einstellungen.
async function openFoodSettingsSection(key){
  await ftEnsureLoaded();
  if (!history.state || history.state.view !== 'settings') return; // inzwischen woanders
  pushView('foodTracker');
  renderFoodTracker();
  if (key === 'foto'){ ftOpenPhotoAccessSheet(); return; } // eigenes Fenster, 15h-food-photo.js
  ftSettingsSectionOpen = new Set([key]);
  ftOpenSettingsSheet();
}
// Vereinheitlicht Text für die Suche: Groß/klein, Umlaute und Satzzeichen spielen keine Rolle.
function settingsFold(str){
  return String(str || '').toLowerCase()
    .replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
// Jedes eingetippte Wort muss vorkommen, auch mitten im Wort ("timer" findet "Pausentimer").
function settingsMatches(query, text){
  const hay = settingsFold(text);
  return settingsFold(query).split(' ').every(w => hay.includes(w));
}
// Zeigt je nach Zustand Übersicht, einen Bereich oder die Treffer der Suche.
function settingsApplySearch(){
  const query = settingsPage ? '' : settingsQuery.trim();
  const nav = document.getElementById('settingsNav');
  if (!nav) return;
  nav.hidden = !!settingsPage || !!query;
  let hits = 0;
  app.querySelectorAll('.set-page').forEach(page => {
    const label = page.querySelector('.section-label');
    let first = true;
    page.querySelectorAll('[data-set-words]').forEach(row => {
      const text = [...row.querySelectorAll('.set-text')].map(t => t.textContent).join(' ');
      const show = query ? settingsMatches(query, `${label.textContent} ${text} ${row.dataset.setWords}`) : true;
      row.hidden = !show;
      row.classList.toggle('set-first', show && first);
      if (show){ first = false; if (query) hits++; }
    });
    page.hidden = query ? first : page.dataset.setPage !== settingsPage;
    page.classList.toggle('is-single', !query);
    label.hidden = !query;
  });
  document.getElementById('settingsEmpty').hidden = !query || hits > 0;
}

function renderSettings(){
  const perfModeOn = !!plan.performanceMode;
  const perfThreshold = Number.isInteger(plan.performanceThreshold) && plan.performanceThreshold >= 2 ? plan.performanceThreshold : 3;
  const perfPercentage = currentPerfPercentage();
  // RPE-Erfassung (siehe rpeEnabled() in 04-utils.js): Standardeinstellung ist AUS, da die
  // Eingabe pro Satz einen zusätzlichen Schritt bedeutet, den nicht jeder möchte. Wer sie
  // einschaltet, bekommt zusätzlich RPE-Felder in der aktiven Einheit UND eine RPE-bewusste
  // Performancemodus-Logik (siehe checkPerformanceSuggestion(), 11a-active-session.js).
  const rpeOn = rpeEnabled();
  const themeLabel = plan.themeMode === 'auto' ? 'Automatisch' : (currentThemeMode() === 'light' ? 'Hell' : 'Dunkel');
  const darstellungBadge = isSoftStyle() ? `Weich · ${themeLabel} · ${currentAccentColor().name.replace(' (Standard)', '')}` : `${themeLabel} · ${currentAccentColor().name}`;
  const numberModeLabels = { system: 'Normale Tastatur', wheel: 'Scroll-Rad', keypad: 'Ziffernblock', combo: 'Rad + Block' };
  const zahlBadge = numberModeLabels[numberInputMode()] || '';
  const homeOnTop = homeLayoutMode() !== 'historyFirst';
  const weekStripEnabled = isWeekStripEnabled();
  const foodTrackerEnabled = isFoodTrackerEnabled();
  const ringOn = restRingEnabled();
  // Globale Grundauswahl, welche Statistiken auf Übungsdetailseiten angezeigt werden (siehe
  // PROGRESS_STAT_LABELS/progressStatsHidden weiter oben) — pro Übungsart (Kraft/Zeit) eine
  // eigene Liste, kompaktes Checkbox-Zeilendesign (.stat-toggle-row) statt großer Toggle-Switches.
  function progressStatsSettingsRows(type){
    const ord = progressStatsOrder(type);
    const hidden = progressStatsHidden(type);
    const lbls = PROGRESS_STAT_LABELS[type];
    return ord.map(key => {
      const isVisible = !hidden.includes(key);
      return `
        <button class="stat-toggle-row ${isVisible ? 'checked' : ''}" data-progress-stat-toggle="${type}:${key}" type="button" role="switch" aria-checked="${isVisible}">
          <span class="stat-toggle-check">✓</span>
          <span>${lbls[key] || key}</span>
        </button>
      `;
    }).join('');
  }
  const progressStatsBadge = (type) => progressStatsHidden(type).length ? `${progressStatsHidden(type).length} ausgeblendet` : '';
  const progressStatsWords = (type) => Object.values(PROGRESS_STAT_LABELS[type]).join(' ');
  const restDefault = plan.defaultRestSeconds || null;
  const restCustom = !!restDefault && ![30, 60, 90].includes(restDefault);
  // Kurzer Stand je Bereich, damit man auf der Übersicht sieht, was eingestellt ist.
  const hiddenStats = progressStatsHidden('weight').length + progressStatsHidden('time').length;
  const navSummary = {
    design: darstellungBadge,
    training: [plan.splitMode ? SPLIT_MODE_LABELS[plan.splitMode] : 'Kein Split', perfModeOn ? 'Performancemodus' : '', rpeOn ? 'RPE' : ''].filter(Boolean).join(' · '),
    pause: [restDefault ? `Pause ${restDefault} s` : 'Pausentimer aus', plan.wakeLockEnabled === true ? 'Bildschirm bleibt an' : ''].filter(Boolean).join(' · '),
    essen: foodTrackerEnabled ? 'Tagesziele, Vitamine, Mahlzeiten' : 'Essenstracker aus',
    statistik: hiddenStats ? `${hiddenStats} Werte ausgeblendet` : 'Alle Werte sichtbar',
    koerper: [plan.bodyWeight != null ? `${formatGermanNumber(plan.bodyWeight)} kg` : '', plan.bodyHeightCm != null ? `${formatGermanNumber(plan.bodyHeightCm)} cm` : ''].filter(Boolean).join(' · ') || 'Gewicht, Größe, Geschlecht',
    daten: lastExportAt ? `Letzte Sicherung am ${new Date(lastExportAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : 'Noch keine Sicherung',
  };

  app.innerHTML = `
    ${sdHeaderHTML(settingsPage ? SETTINGS_PAGES.find(p => p[0] === settingsPage)[1] : 'Einstellungen')}

    ${settingsPage ? '' : `
    <label class="pl-search set-search">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input type="search" id="settingsSearch" placeholder="Einstellung suchen" aria-label="Einstellung suchen" value="${esc(settingsQuery)}" autocomplete="off" enterkeyhint="search">
      <button type="button" class="pl-search-clear" id="settingsSearchClear" aria-label="Suche leeren" ${settingsQuery ? '' : 'hidden'}>✕</button>
    </label>`}
    <div class="set-group" id="settingsNav">
      ${SETTINGS_PAGES.map(([key, title]) => `
      <div class="muscle-group">
        <button class="muscle-group-header" data-set-nav="${key}" type="button">
          ${settingsTextHTML(title, esc(navSummary[key]))}
          <span class="mg-meta"><span class="mg-arrow">▸</span></span>
        </button>
      </div>`).join('')}
    </div>
    <div class="history-empty" id="settingsEmpty" hidden>Keine Einstellung gefunden. Versuch es mit einem anderen Wort.</div>

    <section class="set-page" data-set-page="design">
      <div class="section-label">Design und Startseite</div>
      <div class="set-group">
      ${settingsRowHTML('Farbmodus', '', 'hell dunkel auto automatisch dark light nachtmodus', `
        <div class="theme-mode-seg" role="radiogroup" aria-label="Farbmodus">
          ${[['light', 'Hell'], ['auto', 'Auto'], ['dark', 'Dunkel']].map(([m, l]) => `<button class="theme-mode-btn ${(plan.themeMode === m || (m === 'dark' && !plan.themeMode)) ? 'active' : ''}" data-theme-mode="${m}" type="button" role="radio" aria-checked="${plan.themeMode === m}">${l}</button>`).join('')}
        </div>`)}
      ${settingsAccordionSection('darstellung', 'Stil und Farbe', 'Aussehen der ganzen App', 'darstellung klassisch weich akzentfarbe hintergrund theme themes app-symbol icon textfarbe', `
      <div style="text-align:left; padding:14px 16px;">
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">Stil</label>
        <div class="wizard-choice-list" style="margin-bottom:18px;">
          <button class="wizard-choice ${!isSoftStyle() ? 'selected' : ''}" data-ui-style="classic">Klassisch</button>
          <button class="wizard-choice ${isSoftStyle() ? 'selected' : ''}" data-ui-style="soft">Weich</button>
        </div>
        <div style="display:flex; align-items:center; gap:14px; margin-bottom:18px;">
          <img src="${appSymbolUrl()}" alt="App-Symbol" width="52" height="52" style="flex-shrink:0;">
          <div style="font-size:12px; line-height:1.45; color:var(--muted);"><b style="color:var(--text);">App-Symbol</b><br>Passt sich Stil und Farbe an. Auf dem Startbildschirm wechselt es erst später, meist nach einer Rückfrage von Android.</div>
        </div>
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">Akzentfarbe</label>
        <button class="muscle-group-header" id="accentPickerToggle" type="button" style="margin-bottom:${accentPickerOpen ? '12px' : '0'};">
          <span class="mg-name" style="display:flex; align-items:center; gap:10px; font-family:inherit; font-size:14px; letter-spacing:normal;">
            <span style="width:20px; height:20px; border-radius:7px; background:${accentDisplayHex(currentAccentColor().hex)}; display:inline-block; flex-shrink:0;"></span>
            ${currentAccentColor().name}
          </span>
          <span class="mg-meta"><span class="mg-arrow">${accentPickerOpen ? '▾' : '▸'}</span></span>
        </button>
        <div class="accent-swatch-grid" style="display:${accentPickerOpen ? 'grid' : 'none'};">
          ${appAccentSwatches().map(c => `
            <button class="accent-swatch ${currentAccentColor().id === c.id ? 'selected' : ''}" data-accent-id="${c.id}" data-accent-hex="${c.hex}" data-favorite="${c.isFavorite ? '1' : ''}" style="background:${accentDisplayHex(c.hex)};" aria-label="${c.name}"></button>
          `).join('')}
        </div>
        <button class="accent-custom-btn" id="accentCustomBtn" type="button" style="display:${accentPickerOpen ? 'flex' : 'none'};">
          <img class="accent-custom-btn-icon" src="${ICON_COLORWHEEL}" alt="">
          Eigene Farbe wählen
        </button>
        <div style="display:${isSoftStyle() ? 'none' : 'block'};">
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 10px;">Themes</label>
        <button class="muscle-group-header" id="bgPickerToggle" type="button" style="margin-bottom:${bgPickerOpen ? '12px' : '0'};">
          <span class="mg-name" style="display:flex; align-items:center; gap:10px; font-family:inherit; font-size:14px; letter-spacing:normal;">
            <span style="width:20px; height:20px; border-radius:7px; background:${currentBgColor() ? currentBgColor().hex : 'var(--bg)'}; border:1px solid var(--border); display:inline-block; flex-shrink:0;"></span>
            ${currentBgColor() ? currentBgColor().name : 'Standard'}
          </span>
          <span class="mg-meta"><span class="mg-arrow">${bgPickerOpen ? '▾' : '▸'}</span></span>
        </button>
        <div class="accent-swatch-grid" style="display:${bgPickerOpen ? 'grid' : 'none'};">
          <button class="accent-swatch ${!currentBgColor() ? 'selected' : ''}" data-bg-id="default" style="background:var(--surface-2); border:1px dashed var(--border); display:flex; align-items:center; justify-content:center; font-size:15px; color:var(--muted);" aria-label="Standard">✕</button>
          ${bgSwatchesForCurrentMode().map(c => `
            <button class="accent-swatch ${currentBgColor() && currentBgColor().id === c.id ? 'selected' : ''}" data-bg-id="${c.id}" data-bg-hex="${c.hex}" data-favorite="${c.isFavorite ? '1' : ''}" style="background:${c.hex}; ${c.isFavorite ? '' : 'border:1px solid var(--border);'}" aria-label="${c.name}"></button>
          `).join('')}
        </div>
        <button class="accent-custom-btn" id="bgCustomBtn" type="button" style="display:${bgPickerOpen ? 'flex' : 'none'};">
          <img class="accent-custom-btn-icon" src="${ICON_COLORWHEEL}" alt="">
          Eigene Farbe wählen
        </button>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 8px;">Textfarbe auf Akzentfarbe</label>
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:11px; color:var(--muted); white-space:nowrap;">Dunkler Text</span>
          <input type="range" id="accentContrastSlider" min="0" max="1" step="0.01" value="${currentAccentContrastThreshold()}" style="flex:1; accent-color: var(--accent);">
          <span style="font-size:11px; color:var(--muted); white-space:nowrap;">Weißer Text</span>
        </div>
        </div>
      </div>
      `, isSoftStyle() ? `Weich · ${currentAccentColor().name.replace(' (Standard)', '')}` : currentAccentColor().name)}
      ${settingsAccordionSection('schriftart', 'Schriftart', 'Auch eigene Schriften möglich', 'font schrift hochladen text', `
      <div style="text-align:left; padding:14px 16px;">
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">App-Schriftart</label>
        <button class="muscle-group-header" id="fontPickerBtn" type="button">
          <span class="mg-name" style="font-family:${currentFontOption().family}; font-size:16px; letter-spacing:normal; text-transform:none;">${currentFontOption().name}</span>
          <span class="mg-meta"><span class="mg-arrow">▸</span></span>
        </button>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 10px;">Eigene Schriftarten</label>
        <button class="muscle-group-header" id="customFontsToggle" type="button" style="margin-bottom:${customFontsListOpen ? '12px' : '0'};">
          <span class="mg-name" style="font-family:inherit; font-size:14px; letter-spacing:normal; text-transform:none;">${customFonts.length ? `${customFonts.length} hochgeladen` : 'Noch keine hochgeladen'}</span>
          <span class="mg-meta"><span class="mg-arrow">${customFontsListOpen ? '▾' : '▸'}</span></span>
        </button>
        <div style="display:${customFontsListOpen ? 'block' : 'none'};">
          ${customFonts.map(f => `
            <div class="muscle-group-header settings-static-row" style="margin-top:8px;">
              <span class="mg-name font-preview-item" style="font-family:'${esc(f.cssName)}', sans-serif; font-size:15px; letter-spacing:normal; text-transform:none;">${esc(f.name)}</span>
              <button class="icon-x" data-remove-custom-font="${f.id}" aria-label="${esc(f.name)} löschen">✕</button>
            </div>
          `).join('')}
          <button class="accent-custom-btn" id="fontUploadBtn" type="button" style="margin-top:10px; justify-content:center;">
            Eigene Schriftart hochladen
          </button>
          <input type="file" id="fontUploadInput" accept=".ttf,.otf,.woff,.woff2" multiple style="display:none;">
        </div>
      </div>
      `, currentFontOption().id === 'default' ? '' : currentFontOption().name)}
      ${settingsToggleHTML('weekStripToggle', 'Kalender', 'Wochenleiste auf der Startseite', 'woche wochentage datum', weekStripEnabled)}
      ${isSoftStyle() ? '' : settingsToggleHTML('homeLayoutToggle', 'Training oben anzeigen', 'Startknopf steht über dem Verlauf', 'reihenfolge startseite', homeOnTop)}
      </div>
    </section>

    <section class="set-page" data-set-page="training">
      <div class="section-label">Training</div>
      <div class="set-group">
      ${settingsAccordionSection('split', 'Trainings-Split', 'Bestimmt dein nächstes Training', 'oberkörper unterkörper push pull legs ganzkörper aufteilung rotation', `
      <div style="text-align:left; padding:14px 16px;">
        <div class="wizard-choice-list">
          <button class="wizard-choice ${!plan.splitMode ? 'selected' : ''}" data-split-mode="">Aus</button>
          <button class="wizard-choice ${plan.splitMode === 'okuk' ? 'selected' : ''}" data-split-mode="okuk">Oberkörper / Unterkörper</button>
          <button class="wizard-choice ${plan.splitMode === 'ppl' ? 'selected' : ''}" data-split-mode="ppl">Push / Pull / Legs</button>
          <button class="wizard-choice ${plan.splitMode === 'gkgk' ? 'selected' : ''}" data-split-mode="gkgk">Ganzkörper</button>
        </div>
      </div>
      `, plan.splitMode ? SPLIT_MODE_LABELS[plan.splitMode] : 'Aus')}
      ${settingsAccordionSection('zahleneingabe', 'Zahleneingabe', 'Für Gewicht und Wiederholungen', 'tastatur scroll-rad scrollrad ziffernblock eingabe', `
      <div style="text-align:left; padding:14px 16px;">
        <div class="wizard-choice-list">
          <button class="wizard-choice ${numberInputMode() === 'system' ? 'selected' : ''}" data-mode="system">Normale Tastatur</button>
          <button class="wizard-choice ${numberInputMode() === 'wheel' ? 'selected' : ''}" data-mode="wheel">Scroll-Rad</button>
          <button class="wizard-choice ${numberInputMode() === 'keypad' ? 'selected' : ''}" data-mode="keypad">Ziffernblock</button>
          <button class="wizard-choice ${numberInputMode() === 'combo' ? 'selected' : ''}" data-mode="combo">Scroll-Rad + Ziffernblock</button>
        </div>
      </div>
      `, zahlBadge)}
      <div class="muscle-group" data-set-words="progression steigerung vorschlag vorschläge wdh wiederholungen bereich mehr gewicht">
        <div class="muscle-group-header settings-static-row">
          ${settingsTextHTML('Performancemodus', 'Schlägt vor, wann du steigern kannst')}
          ${settingsSwitchHTML('perfModeToggle', 'Performancemodus', perfModeOn)}
        </div>
      <div class="muscle-group-body" style="display:${perfModeOn ? 'block' : 'none'}">
        <div class="perf-setting-row">
          <span>Wdh.-Bereich</span>
          <span><input type="number" inputmode="numeric" min="1" max="50" class="inline-plain-input" id="perfRepsMinInput" enterkeyhint="done" value="${perfRepsRange().min}"> – <input type="number" inputmode="numeric" min="1" max="50" class="inline-plain-input" id="perfRepsMaxInput" enterkeyhint="done" value="${perfRepsRange().max}"></span>
        </div>
        <div class="perf-setting-row">
          <span>${isSoftStyle() ? 'Kraft steigern nach' : 'Steigern nach'}</span>
          <span><input type="number" inputmode="numeric" min="1" max="20" class="inline-plain-input" id="perfRepeatInput" enterkeyhint="done" value="${perfRepeatCount()}"> × gleich</span>
        </div>
        ${isSoftStyle() ? `<div class="perf-setting-row">
          <span>Kardio steigern nach</span>
          <span><input type="number" inputmode="numeric" min="2" max="20" step="1" class="inline-plain-input" id="perfThresholdInput" enterkeyhint="done" value="${perfThreshold}"> × gleich</span>
        </div>
        <div class="perf-setting-row">
          <span>Übungen mit Vorschlag</span>
          <span id="perfPercentageValue">${perfPercentage}%</span>
        </div>
        <div class="perf-slider"><input type="range" id="perfPercentageSlider" min="10" max="100" step="10" value="${perfPercentage}" aria-label="Übungen mit Vorschlag pro Training"></div>` : `
        <div style="padding:6px 16px 14px; text-align:left; font-size:14px; line-height:1.6;">
          Bei Kardio-Übungen: Steigerung vorschlagen ab <input type="number" inputmode="numeric" min="2" max="20" step="1" class="inline-plain-input" id="perfThresholdInput" enterkeyhint="done" value="${perfThreshold}"> mal gleicher Dauer.
        </div>
        <div style="padding:0 16px 14px;">
          <div style="font-size:13px; color:var(--muted); text-align:left; margin-bottom:2px;">Übungen mit Vorschlag pro Training</div>
          <div style="display:flex; align-items:center; gap:10px;">
            <input type="range" id="perfPercentageSlider" min="10" max="100" step="10" value="${perfPercentage}" style="flex:1; accent-color: var(--accent);">
            <span style="font-size:13px; color:var(--text); min-width:38px; text-align:right;" id="perfPercentageValue">${perfPercentage}%</span>
          </div>
        </div>`}
      </div>
      </div>
      ${settingsToggleHTML('rpeToggle', 'RPE-Erfassung', 'Anstrengung von 6 bis 10 je Satz', 'intensität belastung', rpeOn)}
      ${settingsToggleHTML('trainingToolsToggle', 'Trainingstools', 'Zahnrad im Training mit Plus und Minus, Wischen, Haken für alle Sätze, Plattenrechner, Warm-up, Deload, Supersätzen und Studio', 'abhaken aufwärmen scheiben hantelscheiben entlastung letztes training werkzeuge', plan.trainingToolsEnabled === true)}
      ${settingsRowHTML('Stangengewicht', 'Damit rechnet der Plattenrechner', 'langhantel hantel stange scheiben', `
        <input type="text" inputmode="decimal" class="settings-row-input" id="barWeightSettingsInput" aria-label="Stangengewicht in kg" enterkeyhint="done" placeholder="kg" value="${formatGermanNumber(barWeightKg())}">`)}
      </div>
    </section>

    <section class="set-page" data-set-page="pause">
      <div class="section-label">Pause und Bildschirm</div>
      <div class="set-group">
      <div class="set-stack" data-set-words="pausentimer pausetimer satzpause timer automatisch sekunden">
        ${settingsTextHTML('Standard-Pausentimer', 'Startet die Pause von selbst, sobald du einen Satz abhakst')}
        <div class="tools-rest-row">
          <button class="tools-rest-btn ${!restDefault ? 'is-active' : ''}" type="button" data-set-rest="">Aus</button>
          ${[30, 60, 90].map(s => `<button class="tools-rest-btn ${restDefault === s ? 'is-active' : ''}" type="button" data-set-rest="${s}">${s}s</button>`).join('')}
          <button class="tools-rest-btn ${restCustom ? 'is-active' : ''}" type="button" id="setRestCustom" aria-label="Eigene Pausenlänge">${restCustom ? `${restDefault}s` : '<span class="tools-rest-btn-plus">+</span>'}</button>
        </div>
      </div>
      ${settingsToggleHTML('restRingToggle', isSoftStyle() ? 'Flüssigkeit im Timer' : 'Fortschrittsring um Timer', 'Zeigt, wie viel Pause noch übrig ist', 'pausentimer kreis fortschrittsring', ringOn)}
      ${settingsToggleHTML('wakeLockToggle', 'Bildschirm anlassen', 'Handy geht im Training nicht in den Ruhezustand', 'display wach sperre', plan.wakeLockEnabled === true)}
      ${settingsToggleHTML('trainingNotificationToggle', 'Trainingsbenachrichtigung', 'Aktuelle Übung als Mitteilung auf dem Handy', 'push nachricht sperrbildschirm', trainingNotificationEnabled())}
      ${settingsToggleHTML('fullscreenToggle', 'Vollbild', 'Blendet die Leisten des Handys aus', 'statusleiste fullscreen', themeWantsFullscreen())}
      </div>
    </section>

    <section class="set-page" data-set-page="essen">
      <div class="section-label">Essen</div>
      <div class="set-group">
      ${settingsToggleHTML('foodTrackerToggle', 'Essenstracker', 'Kalorien, Makros und Vitamine erfassen', foodTrackerEnabled ? 'ernährung' : 'ernährung tagesziele kalorienziel protein supplements mahlzeiten mineralstoffe', foodTrackerEnabled)}
      ${!foodTrackerEnabled ? '' : [
        ['ziele', 'Tagesziele', 'Kalorien, Protein, Kohlenhydrate und Fett', 'kalorienziel kcal eiweiß makros'],
        ['mikro', 'Vitamine und Mineralstoffe', 'Referenzwerte, eigene Ziele und Supplements', 'mikronährstoffe dge nahrungsergänzung'],
        ['foto', 'Mahlzeiten per Foto und Text', 'Handy koppeln, Verbrauch ansehen', 'kamera bild essensliste schreiben ki claude sonnet analyse kosten limit guthaben code'],
        ['gespeicherteMahlzeiten', 'Gespeicherte Mahlzeiten', 'Bearbeiten oder löschen', 'rezepte gerichte'],
        ['autoMahlzeiten', 'Automatisch täglich eintragen', 'Mahlzeiten, die jeden Tag gleich sind', 'auto frühstück'],
        ['design', 'Design des Essenstrackers', 'Eigene Farben, unabhängig vom Rest der App', 'farbmodus akzentfarbe hintergrund'],
        ['datenSichern', 'Nur Essensdaten sichern', 'Eigene Datei, getrennt vom Training', 'export import backup'],
      ].map(([key, title, hint, words]) => `
      <div class="muscle-group" data-set-words="${words}">
        <button class="muscle-group-header" data-set-food="${key}" type="button">
          ${settingsTextHTML(title, hint)}
          <span class="mg-meta"><span class="mg-arrow">▸</span></span>
        </button>
      </div>`).join('')}
      </div>
    </section>

    <section class="set-page" data-set-page="statistik">
      <div class="section-label">Statistik</div>
      <div class="set-group">
      ${settingsToggleHTML('kcalEstimateToggle', 'Geschätzter Kalorienverbrauch', 'Grobe Schätzung je Training, braucht dein Körpergewicht', 'kcal verbrannt', kcalEstimateEnabled())}
      ${settingsAccordionSection('statsWeight', 'Werte bei Kraftübungen', 'Was auf der Seite einer Übung erscheint', `statistiken diagramme ${progressStatsWords('weight')}`, `
        <div class="set-checks">${progressStatsSettingsRows('weight')}</div>
      `, progressStatsBadge('weight'))}
      ${settingsAccordionSection('statsTime', 'Werte bei Zeitübungen', 'Was auf der Seite einer Übung erscheint', `statistiken diagramme ${progressStatsWords('time')}`, `
        <div class="set-checks">${progressStatsSettingsRows('time')}</div>
      `, progressStatsBadge('time'))}
      </div>
    </section>

    <section class="set-page" data-set-page="koerper">
      <div class="section-label">Körperdaten</div>
      <div class="set-group">
      ${settingsRowHTML('Körpergewicht', 'In kg, mit Verlauf', 'gewicht wiegen waage', `
        <div class="settings-row-btns">
          <button class="progress-stat-editbtn" id="btnBodyWeightHistory" type="button" aria-label="Verlauf" style="margin:0; width:36px; height:36px;"><img src="${ICON_HISTORY}" alt=""></button>
          <input type="text" inputmode="decimal" class="settings-row-input" id="bodyWeightInput" aria-label="Körpergewicht in kg" enterkeyhint="done" placeholder="kg" value="${formatGermanNumber(plan.bodyWeight)}">
        </div>`)}
      ${settingsRowHTML('Körpergröße', 'In cm', 'größe bmi', `
        <input type="text" inputmode="decimal" class="settings-row-input" id="bodyHeightInput" aria-label="Körpergröße in cm" enterkeyhint="done" placeholder="cm" value="${plan.bodyHeightCm != null ? formatGermanNumber(plan.bodyHeightCm) : ''}">`)}
      <div class="set-stack" data-set-words="mann frau männlich weiblich">
        ${settingsTextHTML('Geschlecht', 'Macht mit der Größe die Kalorienschätzung genauer')}
        <div class="period-row" style="margin:0;">
          <button class="period-btn ${plan.bodySex === 'male' ? 'active' : ''}" data-body-sex="male">Männlich</button>
          <button class="period-btn ${plan.bodySex === 'female' ? 'active' : ''}" data-body-sex="female">Weiblich</button>
          <button class="period-btn ${!plan.bodySex ? 'active' : ''}" data-body-sex="">Keine Angabe</button>
        </div>
      </div>
      </div>
    </section>

    <section class="set-page" data-set-page="daten">
      <div class="section-label">Daten und Hilfe</div>
      <div class="set-group">
      <div class="set-stack" data-set-words="backup sicherung sichern export exportieren import importieren wiederherstellen datei handywechsel">
        ${settingsTextHTML('Datensicherung', 'Training und Essen zusammen in einer Datei')}
        <div class="settings-row-btns">
          <button class="btn btn-ghost btn-small" id="btnExport" style="flex:1;">Exportieren</button>
          <button class="btn btn-ghost btn-small" id="btnImport" style="flex:1;">Importieren</button>
        </div>
      </div>
      ${settingsToggleHTML('tutorialToggle', 'Tutorial', 'Führt dich Schritt für Schritt durch die App', 'hilfe tour einführung anleitung', plan.tutorialMode)}
      <div class="set-stack" data-set-words="löschen reset alles zurücksetzen">
        ${settingsTextHTML('App zurücksetzen', 'Du wählst danach, ob Training, Essen oder beides gelöscht wird')}
        <button class="btn btn-danger settings-reset-btn" id="btnReset">App zurücksetzen</button>
      </div>
      <!-- Diagnose-Stempel: zeigt, welche Code-Version wirklich läuft. Bei einer PWA mit
           Cache-First-Service-Worker (sw.js) ist sonst nicht erkennbar, ob ein neues Build
           schon aktiv ist oder noch die alte Fassung aus dem Cache bedient wird. BUILD_STAMP
           (Datum + Uhrzeit des Builds) steht in 04-utils.js. -->
      ${settingsRowHTML('Version', '', 'update stand build', `<span class="set-value">${BUILD_STAMP}</span>`)}
      </div>
      <input type="file" id="importFile" accept="application/json" style="display:none;">
    </section>
  `;

  settingsApplySearch();
  const searchEl = document.getElementById('settingsSearch');
  if (searchEl){
    const clearEl = document.getElementById('settingsSearchClear');
    searchEl.oninput = () => {
      settingsQuery = searchEl.value;
      clearEl.hidden = !settingsQuery;
      settingsApplySearch();
    };
    searchEl.onkeydown = (ev) => { if (ev.key === 'Enter') searchEl.blur(); };
    clearEl.onclick = () => { searchEl.value = ''; searchEl.oninput(); searchEl.focus(); };
  }
  app.querySelectorAll('[data-set-nav]').forEach(btn => { btn.onclick = () => goSettingsPage(btn.dataset.setNav); });
  app.querySelectorAll('[data-set-food]').forEach(btn => { btn.onclick = () => openFoodSettingsSection(btn.dataset.setFood); });
  app.querySelectorAll('[data-set-rest]').forEach(btn => {
    btn.onclick = async () => {
      plan.defaultRestSeconds = btn.dataset.setRest ? Number(btn.dataset.setRest) : null;
      await saveJSON('plan', plan);
      renderSettings();
    };
  });
  document.getElementById('setRestCustom').onclick = () => openDefaultRestCustomPrompt(() => renderSettings());
  document.getElementById('btnBack').onclick = () => history.back();
  app.querySelectorAll('[data-settingsgroup]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.settingsgroup;
      if (settingsSectionOpen.has(key)) settingsSectionOpen.delete(key); else settingsSectionOpen.add(key);
      renderSettings();
    };
  });
  app.querySelectorAll('[data-progress-stat-toggle]').forEach(btn => {
    btn.onclick = async () => {
      const [type, key] = btn.dataset.progressStatToggle.split(':');
      const willBeOn = !btn.classList.contains('checked');
      const current = progressStatsHidden(type);
      const newHidden = willBeOn ? current.filter(k => k !== key) : [...current, key];
      await setProgressStatsHidden(type, newHidden);
      renderSettings();
    };
  });
  const fsToggle = document.getElementById('fullscreenToggle');
  if (fsToggle) fsToggle.onclick = async () => {
    const on = !fsToggle.classList.contains('on');
    fsToggle.classList.toggle('on', on);
    fsToggle.setAttribute('aria-checked', String(on));
    await setFullscreenEnabled(on);
  };
  app.querySelectorAll('[data-ui-style]').forEach(btn => {
    btn.onclick = async () => {
      plan.uiStyle = btn.dataset.uiStyle === 'soft' ? 'soft' : 'classic';
      await saveJSON('plan', plan);
      applyTheme();
      renderSettings();
    };
  });
  app.querySelectorAll('[data-theme-mode]').forEach(btn => {
    btn.onclick = async () => {
      const mode = btn.dataset.themeMode;
      plan.themeMode = mode;
      // Eine eigene Hintergrundfarbe, die zum neuen Modus nicht passt, wird verworfen: Sonst
      // blieb die App nach dem Wechsel auf "Hell" faktisch dunkel, weil die übersteuerte
      // Hintergrundfarbe den Modus-Standard weiterhin überschrieb — Text und Rahmen kamen aber
      // aus dem Hellmodus. Der Modus gewinnt also gegen eine unpassende Farbwahl; eine bereits
      // passende eigene Farbe (z.B. Warmweiß beim Wechsel Hell→Hell-Variante) bleibt erhalten.
      const bg = currentBgColor();
      if (bg && !bgFitsThemeMode(bg.hex, currentThemeMode())){
        plan.bgColorId = 'default';
        delete plan.bgCustomHex;
      }
      await saveJSON('plan', plan);
      applyTheme();
      renderSettings();
    };
  });
  app.querySelectorAll('[data-split-mode]').forEach(btn => {
    btn.onclick = async () => {
      plan.splitMode = btn.dataset.splitMode || null;
      await saveJSON('plan', plan);
      renderSettings();
    };
  });
  const accentPickerToggleEl = document.getElementById('accentPickerToggle');
  if (accentPickerToggleEl) accentPickerToggleEl.onclick = (ev) => {
    ev.stopPropagation();
    accentPickerOpen = !accentPickerOpen;
    renderSettings();
  };

  // Schriftart-Picker (Design → Schriftart): eigenes Popup mit Suchfeld + scrollbarer Liste
  // statt des generischen Scroll-Rads, siehe openFontPickerSheet().
  const fontPickerBtnEl = document.getElementById('fontPickerBtn');
  if (fontPickerBtnEl) fontPickerBtnEl.onclick = () => openFontPickerSheet();
  const customFontsToggleEl = document.getElementById('customFontsToggle');
  if (customFontsToggleEl) customFontsToggleEl.onclick = (ev) => {
    ev.stopPropagation();
    customFontsListOpen = !customFontsListOpen;
    renderSettings();
  };
  const fontUploadBtnEl = document.getElementById('fontUploadBtn');
  const fontUploadInputEl = document.getElementById('fontUploadInput');
  if (fontUploadBtnEl && fontUploadInputEl) fontUploadBtnEl.onclick = () => fontUploadInputEl.click();
  if (fontUploadInputEl) fontUploadInputEl.onchange = async () => {
    const files = Array.from(fontUploadInputEl.files || []);
    if (!files.length) return;
    const FORMAT_BY_EXT = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' };
    for (const file of files){
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const formatHint = FORMAT_BY_EXT[ext];
      if (!formatHint){
        appNotice(`„${file.name}“ wird nicht unterstützt`, 'Erlaubt sind .ttf, .otf, .woff und .woff2.');
        continue;
      }
      // Datei als Base64-Data-URL einlesen, damit sie komplett offline funktioniert (kein
      // separater Datei-Server nötig) — siehe registerCustomFontFaces().
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      }).catch(() => null);
      if (!dataUrl) continue;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const displayName = (file.name.replace(/\.[^.]+$/, '') || 'Eigene Schrift').slice(0, 40);
      const entry = { id, name: displayName, cssName: `CustomFont-${id}`, dataUrl, formatHint };
      customFonts.push(entry);
      registerCustomFontFaces();
    }
    await saveJSON('customFonts', customFonts);
    fontUploadInputEl.value = '';
    customFontsListOpen = true;
    renderSettings();
  };
  app.querySelectorAll('[data-remove-custom-font]').forEach(btn => {
    btn.onclick = async (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.removeCustomFont;
      customFonts = customFonts.filter(f => f.id !== id);
      await saveJSON('customFonts', customFonts);
      // War die gelöschte Schrift gerade aktiv, zurück auf die App-Standardschrift springen,
      // statt auf eine jetzt nicht mehr existierende id zu verweisen.
      if (plan.fontId === `custom:${id}`){
        plan.fontId = 'default';
        await saveJSON('plan', plan);
        applyTheme();
      }
      renderSettings();
    };
  });

  wireAccentSwatchInteractions();
  const accentCustomBtn = document.getElementById('accentCustomBtn');
  if (accentCustomBtn) accentCustomBtn.onclick = (ev) => { ev.stopPropagation(); openAccentColorPickerPrompt(); };
  const bgPickerToggleEl = document.getElementById('bgPickerToggle');
  if (bgPickerToggleEl) bgPickerToggleEl.onclick = (ev) => {
    ev.stopPropagation();
    bgPickerOpen = !bgPickerOpen;
    renderSettings();
  };
  wireBgSwatchInteractions();
  const bgCustomBtn = document.getElementById('bgCustomBtn');
  if (bgCustomBtn) bgCustomBtn.onclick = (ev) => { ev.stopPropagation(); openAccentColorPickerPrompt(null, null, null, true); };
  const accentContrastSlider = document.getElementById('accentContrastSlider');
  if (accentContrastSlider){
    accentContrastSlider.oninput = () => {
      plan.accentContrastThreshold = parseFloat(accentContrastSlider.value);
      applyTheme(); // sofortige Vorschau, während gezogen wird
    };
    accentContrastSlider.onchange = async () => {
      plan.accentContrastThreshold = parseFloat(accentContrastSlider.value);
      await saveJSON('plan', plan);
    };
  }
  app.querySelectorAll('[data-mode]').forEach(btn => {
    btn.onclick = async () => {
      plan.numberInputMode = btn.dataset.mode;
      await saveJSON('plan', plan);
      renderSettings();
    };
  });

  const homeLayoutToggleEl = document.getElementById('homeLayoutToggle'); // nur im Stil „Klassisch“
  if (homeLayoutToggleEl) homeLayoutToggleEl.onclick = async () => {
    plan.homeLayoutMode = homeOnTop ? 'historyFirst' : 'default';
    await saveJSON('plan', plan);
    renderSettings();
  };

  document.getElementById('weekStripToggle').onclick = async () => {
    plan.weekStripEnabled = !weekStripEnabled;
    await saveJSON('plan', plan);
    renderSettings();
  };

  document.getElementById('tutorialToggle').onclick = async () => {
    if (plan.tutorialMode) { await setTutorialMode(false); renderSettings(); }
    else await setTutorialMode(true);
  };

  document.getElementById('foodTrackerToggle').onclick = async () => {
    plan.foodTrackerEnabled = !foodTrackerEnabled;
    await saveJSON('plan', plan);
    renderSettings();
  };

  const wakeLockToggleEl = document.getElementById('wakeLockToggle');
  if (wakeLockToggleEl) wakeLockToggleEl.onclick = async () => {
    const willBeOn = plan.wakeLockEnabled !== true;
    plan.wakeLockEnabled = willBeOn;
    // Direkt reagieren, falls gerade ein Training läuft: sofort anfordern bzw.
    // freigeben, statt erst beim nächsten Trainingsstart wirksam zu werden.
    if (active){
      if (willBeOn) requestTrainingWakeLock();
      else releaseTrainingWakeLock();
    }
    await saveJSON('plan', plan);
    renderSettings();
  };

  const trainingNotificationToggleEl = document.getElementById('trainingNotificationToggle');
  if (trainingNotificationToggleEl) trainingNotificationToggleEl.onclick = async () => {
    const wasEnabled = trainingNotificationEnabled(); // Standard AUS (undefined zählt als aus)
    plan.trainingNotificationEnabled = !wasEnabled;
    // Direkt reagieren, falls gerade ein Training läuft: beim Ausschalten die gerade
    // angezeigte Benachrichtigung sofort entfernen, beim Einschalten sofort neu setzen —
    // sonst würde die Änderung erst beim nächsten Trainingsstart wirksam.
    if (active){
      if (plan.trainingNotificationEnabled) syncActiveTrainingNotification(true);
      else clearActiveTrainingNotification();
    }
    await saveJSON('plan', plan);
    renderSettings();
  };

  const kcalEstimateToggleEl = document.getElementById('kcalEstimateToggle');
  if (kcalEstimateToggleEl) kcalEstimateToggleEl.onclick = async () => {
    const wasEnabled = kcalEstimateEnabled(); // Standard AUS (undefined zählt als aus)
    plan.kcalEstimateEnabled = !wasEnabled;
    await saveJSON('plan', plan);
    renderSettings();
  };

  const trainingToolsToggleEl = document.getElementById('trainingToolsToggle');
  if (trainingToolsToggleEl) trainingToolsToggleEl.onclick = async () => {
    const willBeOn = plan.trainingToolsEnabled !== true;
    plan.trainingToolsEnabled = willBeOn;
    await saveJSON('plan', plan);
    renderSettings();
  };

  const barWeightSettingsInputEl = document.getElementById('barWeightSettingsInput');
  if (barWeightSettingsInputEl){
    const saveBarWeightSettings = async () => {
      const val = parseGermanNumber(barWeightSettingsInputEl.value);
      plan.barWeightKg = (barWeightSettingsInputEl.value && !isNaN(val) && val >= 0) ? val : BAR_WEIGHT_KG_DEFAULT;
      await saveJSON('plan', plan);
      barWeightSettingsInputEl.value = formatGermanNumber(barWeightKg());
    };
    barWeightSettingsInputEl.onkeydown = (ev) => {
      if (ev.key === 'Enter'){ ev.preventDefault(); barWeightSettingsInputEl.blur(); }
    };
    barWeightSettingsInputEl.onchange = saveBarWeightSettings;
  }


  const bodyWeightHistoryBtnEl = document.getElementById('btnBodyWeightHistory');
  if (bodyWeightHistoryBtnEl) bodyWeightHistoryBtnEl.onclick = () => goBodyWeightChart();

  const bodyWeightInputEl = document.getElementById('bodyWeightInput');
  if (bodyWeightInputEl){
    bodyWeightInputEl.onkeydown = (ev) => {
      if (ev.key === 'Enter'){
        ev.preventDefault();
        bodyWeightInputEl.blur(); // löst onchange aus und schließt die virtuelle Tastatur
      }
    };
    bodyWeightInputEl.onchange = async (e) => {
      const v = e.target.value === '' ? null : parseGermanNumber(e.target.value);
      // Ein geleertes Feld setzt nur den aktuellen Stand zurück (wie bisher) — der bereits
      // erfasste Verlauf (plan.bodyWeightLog) bleibt dabei unangetastet, da ein Leeren des
      // Feldes kein "ich hatte nie ein Gewicht" bedeutet, sondern nur "aktuell unbekannt".
      if (v === null || isNaN(v)) plan.bodyWeight = null;
      else logBodyWeight(v);
      await saveJSON('plan', plan);
    };
  }

  const bodyHeightInputEl = document.getElementById('bodyHeightInput');
  if (bodyHeightInputEl){
    bodyHeightInputEl.onkeydown = (ev) => {
      if (ev.key === 'Enter'){
        ev.preventDefault();
        bodyHeightInputEl.blur();
      }
    };
    bodyHeightInputEl.onchange = async (e) => {
      const v = e.target.value === '' ? null : parseGermanNumber(e.target.value);
      plan.bodyHeightCm = (v === null || isNaN(v)) ? null : v;
      await saveJSON('plan', plan);
    };
  }
  app.querySelectorAll('[data-body-sex]').forEach(btn => {
    btn.onclick = async () => {
      plan.bodySex = btn.dataset.bodySex || null;
      await saveJSON('plan', plan);
      renderSettings();
    };
  });

  const perfModeToggleEl = document.getElementById('perfModeToggle');
  if (perfModeToggleEl) perfModeToggleEl.onclick = async () => {
    plan.performanceMode = !plan.performanceMode;
    await saveJSON('plan', plan);
    renderSettings();
  };

  const rpeToggleEl = document.getElementById('rpeToggle');
  if (rpeToggleEl) rpeToggleEl.onclick = async () => {
    plan.rpeEnabled = !rpeEnabled();
    await saveJSON('plan', plan);
    renderSettings();
  };

  const wirePerfRepsInput = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); el.blur(); } };
    el.onchange = async () => {
      let v = parseInt(el.value, 10);
      if (!Number.isFinite(v)) v = key === 'perfRepsMin' ? 8 : 12;
      plan[key] = Math.max(1, Math.min(50, v));
      // Bereich immer gültig halten (min ≤ max)
      const r = perfRepsRange();
      if (key === 'perfRepsMin' && plan.perfRepsMin > r.max) plan.perfRepsMax = plan.perfRepsMin;
      if (key === 'perfRepsMax' && plan.perfRepsMax < (Number.isInteger(plan.perfRepsMin) ? plan.perfRepsMin : 8)) plan.perfRepsMin = plan.perfRepsMax;
      await saveJSON('plan', plan);
      renderSettings();
    };
  };
  wirePerfRepsInput('perfRepsMinInput', 'perfRepsMin');
  wirePerfRepsInput('perfRepsMaxInput', 'perfRepsMax');
  const perfRepeatInputEl = document.getElementById('perfRepeatInput');
  if (perfRepeatInputEl){
    perfRepeatInputEl.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); perfRepeatInputEl.blur(); } };
    perfRepeatInputEl.onchange = async () => {
      let v = parseInt(perfRepeatInputEl.value, 10);
      if (!Number.isFinite(v) || v < 1) v = 1;
      plan.perfRepeatCount = Math.min(20, v);
      await saveJSON('plan', plan);
      renderSettings();
    };
  }

  const perfThresholdInputEl = document.getElementById('perfThresholdInput');
  if (perfThresholdInputEl){
    perfThresholdInputEl.onkeydown = (ev) => {
      if (ev.key === 'Enter'){ ev.preventDefault(); perfThresholdInputEl.blur(); }
    };
    perfThresholdInputEl.onchange = async (e) => {
      let v = parseInt(e.target.value, 10);
      if (!Number.isFinite(v) || v < 2) v = 2;
      if (v > 20) v = 20;
      plan.performanceThreshold = v;
      await saveJSON('plan', plan);
      renderSettings();
    };
  }

  const perfPercentageSliderEl = document.getElementById('perfPercentageSlider');
  if (perfPercentageSliderEl){
    const perfPercentageValueEl = document.getElementById('perfPercentageValue');
    perfPercentageSliderEl.oninput = () => {
      // Auf 10er-Schritte einrasten (step=10 im Markup übernimmt das meistens schon selbst,
      // hier zusätzlich als Sicherheitsnetz) und die Prozentanzeige live mitziehen.
      const snapped = Math.round(parseInt(perfPercentageSliderEl.value, 10) / 10) * 10;
      perfPercentageSliderEl.value = snapped;
      if (perfPercentageValueEl) perfPercentageValueEl.textContent = snapped + '%';
    };
    perfPercentageSliderEl.onchange = async () => {
      const snapped = Math.round(parseInt(perfPercentageSliderEl.value, 10) / 10) * 10;
      plan.performancePercentage = snapped;
      await saveJSON('plan', plan);
    };
  }

  const restRingToggleEl = document.getElementById('restRingToggle');
  if (restRingToggleEl) restRingToggleEl.onclick = async () => {
    plan.showRestRing = !ringOn;
    await saveJSON('plan', plan);
    renderSettings();
  };

  const btnExportEl = document.getElementById('btnExport');
  if (btnExportEl) btnExportEl.onclick = async () => {
    // Essenstracker-Daten müssen geladen sein, BEVOR das Backup gebaut wird — initFoodTracker()
    // ist idempotent, falls der Essenstracker in dieser Sitzung schon offen war, lädt es nichts
    // erneut nach. Das gemeinsame Backup enthält jetzt auch die Ernährungsdaten (siehe
    // ftBuildExportPayload(), 15-food-tracker.js) — ein Export deckt beides ab, statt dass man
    // Training und Essenstracker separat sichern muss. Der eigenständige Essenstracker-Export
    // in dessen eigenen Einstellungen bleibt zusätzlich bestehen, falls nur die Ernährungsdaten
    // gebraucht werden.
    await ftEnsureLoaded();
    const nowISO = new Date().toISOString();
    const payload = { version: 1, exportedAt: nowISO, plan, sessions, lastPerformance, food: ftBuildExportPayload() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trainingsplan-export-${nowISO.slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    // Zeitpunkt merken für die Backup-Erinnerung auf der Startseite (siehe renderHome(),
    // BACKUP_REMINDER_DAYS) — ein Download-Klick ist kein hundertprozentiger Beweis, dass die
    // Datei auch tatsächlich irgendwo gesichert wurde, aber der beste verfügbare Anhaltspunkt.
    lastExportAt = nowISO;
    await saveJSON('lastExportAt', lastExportAt);
    if (document.getElementById('settingsNav')) renderSettings(); // „Letzte Sicherung“ in der Übersicht
  };
  document.getElementById('btnImport').onclick = () => {
    document.getElementById('importFile').click();
  };
  document.getElementById('importFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try{
        const data = JSON.parse(reader.result);
        if (data && data.type === 'essensliste'){ // siehe 15g-food-json.js
          appNotice('Das ist eine Essensliste, kein Backup', 'Öffne den Essenstracker und füge sie dort als Essensliste ein.');
          return;
        }
        const check = validateFullExportPayload(data);
        if (!check.valid){
          appNotice('Kein gültiger Export dieser App', check.errors.join('\n'));
          return;
        }
        let warnMsg = 'Der Import überschreibt deine aktuellen Übungen, Einheiten und den gespeicherten Fortschritt auf diesem Gerät.';
        if (check.cleaned.food) warnMsg += ' Enthält die Datei auch Essenstracker-Daten, werden diese ebenfalls überschrieben.';
        if (check.droppedExercises > 0 || check.droppedSessions > 0){
          warnMsg += '\n\nHinweis: ' +
            (check.droppedExercises > 0 ? `${check.droppedExercises} Übung(en) ` : '') +
            (check.droppedExercises > 0 && check.droppedSessions > 0 ? 'und ' : '') +
            (check.droppedSessions > 0 ? `${check.droppedSessions} Trainingseinheit(en) ` : '') +
            'in der Datei waren unvollständig und werden übersprungen.';
        }
        if (!await appConfirm('Backup importieren?', { text: warnMsg, ok: 'Importieren' })) return;
        plan = check.cleaned.plan;
        sessions = check.cleaned.sessions;
        lastPerformance = check.cleaned.lastPerformance;
        await saveJSON('plan', plan);
        await saveAllSessionsBulk(sessions);
        await saveJSON('lastPerformance', lastPerformance);
        // Essenstracker-Daten nur übernehmen, wenn die Datei welche enthält (gemeinsames
        // Backup, siehe ftBuildExportPayload()/ftApplyImportedData(), 15-food-tracker.js) —
        // ein reiner Trainings-Export (oder ein Export von vor der Zusammenlegung) hat kein
        // "food"-Feld, dann bleiben die vorhandenen Essenstracker-Daten auf diesem Gerät
        // unangetastet.
        if (check.cleaned.food){ await ftEnsureLoaded(); await ftApplyImportedData(check.cleaned.food); }
        planSearchQuery = '';
        planGroupOpen = new Set();
        appNotice('Import erfolgreich');
        renderSettings();
      }catch(err){
        appNotice('Datei konnte nicht gelesen werden', err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  document.getElementById('btnReset').onclick = () => {
    openResetConfirmPrompt(async ({ training, food }) => {
      if (food){
        await ftEnsureLoaded();
        await ftResetAllData();
      }
      if (training){
        clearInterval(timerHandle);
        clearInterval(restInterval);
        restState = null;
        active = null;
        releaseTrainingWakeLock();
        clearActiveTrainingNotification(); // App-Reset ruft persistActiveSession() nicht auf
        // Bleiben die Essensdaten erhalten, bleibt auch der Essenstracker eingeschaltet.
        const keepFoodTracker = !food && plan.foodTrackerEnabled;
        plan = JSON.parse(JSON.stringify(DEFAULT_PLAN));
        if (keepFoodTracker) plan.foodTrackerEnabled = true;
        sessions = [];
        lastPerformance = {};
        lastExportAt = null;
        planSearchQuery = '';
        planGroupOpen = new Set();
        await saveJSON('plan', plan);
        await saveAllSessionsBulk(sessions);
        await saveJSON('lastPerformance', lastPerformance);
        await deleteJSON('lastExportAt');
        await saveJSON('activeSession', null);
      }
      // Ohne diesen Aufruf blieben --accent/Hell-Dunkel-Klasse auf dem alten, vor dem Reset
      // gewählten Stand stehen — die Einstellungen zeigten zwar korrekt "Dunkel"/"Gelb" als
      // ausgewählt an (da currentThemeMode()/currentAccentColor() ja brav auf die neuen
      // DEFAULT_PLAN-Werte zurückfallen), aber erst ein erneuter Klick auf einen Swatch hätte
      // das auch tatsächlich sichtbar gemacht.
      applyTheme();
      await appNotice(training && food ? 'App wurde zurückgesetzt' : training ? 'Trainingsdaten wurden gelöscht' : 'Essensdaten wurden gelöscht');
      // Als eigene, neu eingereihte Aufgabe geplant (statt direkt aufgerufen): das Schließen
      // des Code-Bestätigungs-Popups vorhin hat bereits ein history.back() ausgelöst, dessen
      // "popstate"-Event noch aussteht und sonst — je nach Timing — NACH diesem Sprung zum
      // Startbildschirm feuern und die Einstellungen wieder obenauf rendern könnte. So läuft
      // dieser Sprung garantiert als letztes.
      setTimeout(() => {
        replaceView('home');
        renderHome();
      }, 0);
    });
  };
}

// Zeigt ein Popup-Formular zum Anlegen einer komplett neuen Übung — mit denselben Feldern
// wie eine bestehende Zeile im Übungen-Editor (renderExerciseRowHTML(), auf ein temporäres
// Draft-Objekt angewendet). Beim Speichern wird die fertig ausgefüllte Übung direkt in
// plan.exercises eingefügt und gespeichert; die Muskelgruppen-Zuordnung (ex.muscleGroup) ist
// dabei die einzige Stelle, die die Einsortierung in Fortschritt/Frei-Auswahl/Modus-Editor
// steuert (siehe Abschnitt 14 der Trainingsdoku) — kein zusätzlicher Schritt nötig, die
// Übung erscheint danach automatisch überall an der richtigen Stelle.
// Führt beim Anlegen einer neuen Übung nach und nach durch die wichtigsten Fragen statt
// alles auf einmal in einem langen Formular zu zeigen — bewusst weggelassen werden dabei
// Felder, die ohnehin auf sinnvollen Standardwerten bleiben (3 Sätze, 8-12 Wdh, 0 kg
// Startgewicht) oder die automatisch aus anderen Antworten abgeleitet werden (Push/Pull/
// Legs aus der Muskelgruppe, siehe MUSCLE_GROUP_TO_BODYPART; "Muskeln Detail" bleibt leer
// und mainMuscle fällt beim Speichern auf die Muskelgruppe zurück — exakt wie im alten
// Einzelformular). Das Bild ist der letzte Schritt und lässt sich überspringen ("Später"),
// die Übung wird dann ohne Bild gespeichert und kann jederzeit im Übungen-Editor nachträglich
// ein Bild bekommen.
// Picker-Popup für die Übungs-Bibliothek (EXERCISE_LIBRARY) — aufgerufen aus dem ersten
// Schritt von openNewExerciseModal() über den "Aus Vorlagen wählen"-Button neben dem
// Namensfeld. Zeigt alle Bibliotheks-Übungen, die noch nicht im eigenen plan.exercises
// stecken (nach Muskelgruppe sortiert), als ankreuzbare Checkbox-Zeilen (.stat-toggle-row,
// gleiches Muster wie die Statistik-Sichtbarkeits-Liste in den Einstellungen). Mehrfachauswahl
// per Antippen, "Weiter" fügt alle markierten Übungen direkt und vollständig (inkl. passendem
// EXERCISE_INFO-Eintrag über die ID) zu plan.exercises hinzu und speichert. onDone(count) wird
// danach mit der Anzahl hinzugefügter Übungen aufgerufen, damit der Aufrufer (der komplette
// "Übung anlegen"-Dialog) sich selbst schließen und den Übungen-Editor neu zeichnen kann.
function openExerciseLibraryPicker(onDone){
  const existingIds = new Set(plan.exercises.map(e => e.id));
  // Eigene ausgeblendete Übungen (siehe hideExerciseFromPlan()) zusammen mit der allgemeinen
  // Bibliothek anbieten — bei einer ID, die es in beiden gibt, gewinnt die eigene Version
  // (behält z. B. ein selbst hinzugefügtes Bild), daher zuerst die Bibliothek einsortieren und
  // removedExercises danach drüberschreiben.
  const byId = {};
  EXERCISE_LIBRARY.forEach(e => { if (!existingIds.has(e.id)) byId[e.id] = e; });
  (Array.isArray(plan.removedExercises) ? plan.removedExercises : []).forEach(e => {
    if (!existingIds.has(e.id)) byId[e.id] = e;
  });
  const available = Object.values(byId);
  let selected = new Set();
  let query = '';

  function filtered(){
    if (!query.trim()) return available;
    const q = query.trim().toLowerCase();
    return available.filter(e => (e.name + exerciseAliases(e.name)).toLowerCase().includes(q) || (e.muscleGroup || '').toLowerCase().includes(q));
  }

  function listHTML(){
    const list = filtered();
    if (!list.length) return `<div class="history-empty">Keine passenden Übungen gefunden.</div>`;
    const groups = {};
    list.forEach(e => {
      const g = e.muscleGroup || 'Sonstige';
      (groups[g] = groups[g] || []).push(e);
    });
    return MUSCLE_GROUP_ORDER.filter(g => groups[g]).map(g => `
      <div class="section-label" style="margin-top:14px;">${g}</div>
      ${groups[g].map(e => `
        <button type="button" class="stat-toggle-row ${selected.has(e.id) ? 'checked' : ''}" data-lib-id="${e.id}">
          <span class="stat-toggle-check">✓</span>
          <span>${exerciseNameHTML(e.name)}</span>
        </button>
      `).join('')}
    `).join('');
  }

  function render(isFirstRender){
    const existingOverlay = document.getElementById('exerciseLibraryOverlay');
    if (existingOverlay) existingOverlay.remove();

    const overlay = document.createElement('div');
    overlay.className = 'add-exercise-overlay centered-overlay';
    overlay.id = 'exerciseLibraryOverlay';
    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:88vh;">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">Aus Vorlagen wählen</div>
          <button class="add-exercise-modal-close" id="exLibClose" aria-label="Abbrechen">✕</button>
        </div>
        <div style="padding:14px 16px 0;">
          <input type="text" id="exLibSearch" class="plan-search" placeholder="Übung oder Muskel suchen…" value="${query.replace(/"/g,'&quot;')}">
        </div>
        <div class="new-exercise-modal-body" id="exLibBody">${listHTML()}</div>
        <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none;">
          <button class="btn btn-primary" id="exLibNext" style="width:100%;" ${selected.size ? '' : 'disabled'}>Weiter${selected.size ? ` (${selected.size})` : ''}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    // Nur beim allerersten Öffnen einen History-Eintrag pushen (siehe pushOverlayState()-
    // Kommentar oben). render() wird bei jedem Tastendruck im Suchfeld erneut aufgerufen, um
    // die gefilterte Liste zu aktualisieren — ein erneutes pushState() bei jedem Zeichen würde
    // den overlayCloseStack aufblähen und in der mobilen WebView den Eingabefokus/die Tastatur
    // aus dem Textfeld werfen (Bug: Buchstabe eintippen -> Fokus springt sofort wieder raus).
    if (isFirstRender) pushOverlayState(close);

    overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
    document.getElementById('exLibClose').onclick = close;

    const searchInput = document.getElementById('exLibSearch');
    searchInput.onclick = (ev) => ev.stopPropagation();
    searchInput.oninput = (ev) => {
      query = ev.target.value;
      const caret = ev.target.selectionStart;
      render();
      const newInput = document.getElementById('exLibSearch');
      newInput.focus();
      newInput.setSelectionRange(caret, caret);
    };

    overlay.querySelectorAll('[data-lib-id]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.libId;
        if (selected.has(id)) selected.delete(id); else selected.add(id);
        const bodyEl = document.getElementById('exLibBody');
        const scrollTop = bodyEl ? bodyEl.scrollTop : 0;
        render();
        const newBodyEl = document.getElementById('exLibBody');
        if (newBodyEl) newBodyEl.scrollTop = scrollTop;
      };
    });

    document.getElementById('exLibNext').onclick = async () => {
      if (!selected.size) return;
      const toAdd = available.filter(e => selected.has(e.id));
      toAdd.forEach(e => {
        plan.exercises.push({ ...e });
        planGroupOpen.add(e.muscleGroup || 'Sonstige');
      });
      if (Array.isArray(plan.removedExercises)){
        plan.removedExercises = plan.removedExercises.filter(e => !selected.has(e.id));
      }
      await saveJSON('plan', plan);
      popOverlayStateIfOpen();
      removeOverlayEl();
      onDone(toAdd.length, toAdd.map(e => e.id));
    };
  }

  function removeOverlayEl(){
    const el = document.getElementById('exerciseLibraryOverlay');
    if (el) el.remove();
  }
  function close(){
    popOverlayStateIfOpen();
    removeOverlayEl();
  }

  render(true);
}

// onAdded(ids): optional — wird statt renderPlanEditor() aufgerufen (z. B. aus der A/B-Planung,
// die neu angelegte Übungen direkt in den aktuellen Split übernimmt).
function openNewExerciseModal(onAdded){
  const afterAdd = (ids) => { if (onAdded) onAdded(ids); else renderPlanEditor(); };
  const MUSCLE_GROUP_TO_BODYPART = { Beine: 'legs', Bauch: 'legs', Schultern: 'push', Brust: 'push', Rücken: 'pull' };
  let draft = { id: null, name: '', sets: 3, repsMin: 8, repsMax: 12, secondsMin: 30, secondsMax: 60, weight: 0, category: 'oberkoerper', muscleGroup: 'Sonstige', mainMuscle: '', muscles: '', type: 'reps', assisted: false, bodyweightExercise: false };
  let stepIndex = 0;
  // Zählt, wie viele History-Einträge dieser Wizard bisher selbst gepusht hat (ein Eintrag pro
  // vorwärts besuchtem Schritt, siehe render() unten) — BUGFIX: "Später · Fertig" fügte die
  // Übung zwar korrekt hinzu, poppte beim Schließen aber nur EINEN dieser Einträge
  // (popOverlayStateIfOpen() ging bisher von "ein Schritt = ein Eintrag = ein Pop" aus). Bei
  // z. B. 6 besuchten Schritten blieben so 5 "Geister"-Einträge im History-Stack zurück; das
  // eine ausgelöste history.back() traf dadurch auf den POPSTATE-HANDLER, der wegen des noch
  // nicht leeren overlayCloseStack fälschlich einen der übrig gebliebenen Schritt-Rückwärts-
  // Handler auslöste — der Wizard baute sich (mit stepIndex-1) wieder auf, obwohl er eigentlich
  // schon fertig war. Fix: closeOverlay() poppt jetzt in einer Schleife GENAU so oft wie zuvor
  // gepusht wurde (siehe unten), statt sich auf einen einzelnen Pop zu verlassen.
  let pushedStates = 0;

  // Schritt-Definitionen: jeder Schritt liefert sein Inhalts-HTML und verkabelt seine
  // Eingaben selbst. "next()" wird von den einzelnen Schritten aufgerufen, sobald genug
  // Information vorliegt (z. B. direkt nach Tippen einer Option), nicht erst über einen
  // separaten "Weiter"-Button — das hält den Ablauf zügig.
  function stepsFor(){
    const steps = [];

    steps.push({
      title: 'Wie heißt die Übung?',
      render: (body, next) => {
        body.innerHTML = `
          <input type="text" id="wizName" value="${esc(draft.name || '')}" placeholder="z. B. Kreuzheben" style="width:100%; padding:14px; border-radius:8px; border:1px solid var(--border); background:var(--surface-2); color:var(--text); font-size:16px;">
          <button class="btn btn-primary" id="wizNameNext" style="width:100%; margin-top:16px;">Weiter</button>
          <button class="btn btn-ghost" id="wizFromLibrary" style="width:100%; margin-top:10px;">Aus Vorlagen wählen ›</button>
        `;
        const input = body.querySelector('#wizName');
        // Kein Auto-Focus mehr hier: das ließ beim Öffnen des "Übung hinzufügen"-Dialogs sofort
        // die Tastatur aufpoppen, obwohl viele Nutzer:innen zuerst auf "Aus Vorlagen wählen ›"
        // tippen wollen. Fokus/Tastatur erscheinen jetzt erst, wenn aktiv ins Feld getippt wird.
        const submit = () => {
          if (!input.value.trim()){ appNotice('Bitte einen Namen eintragen'); return; }
          draft.name = input.value.trim();
          next();
        };
        input.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); input.blur(); submit(); } };
        body.querySelector('#wizNameNext').onclick = submit;
        body.querySelector('#wizFromLibrary').onclick = () => {
          openExerciseLibraryPicker((count, ids) => {
            closeOverlay();
            if (count) afterAdd(ids);
          });
        };
      }
    });

    steps.push({
      title: 'Wie wird trainiert?',
      render: (body, next) => {
        body.innerHTML = `
          <div class="wizard-choice-list">
            <button class="wizard-choice ${draft.type === 'reps' ? 'selected' : ''}" data-val="reps">Wiederholungen</button>
            <button class="wizard-choice ${draft.type === 'time' ? 'selected' : ''}" data-val="time">Zeit (z. B. Plank)</button>
            <button class="wizard-choice ${draft.type === 'cardio' ? 'selected' : ''}" data-val="cardio">Kardio (Laufband, Rudern, …)</button>
          </div>
        `;
        body.querySelectorAll('.wizard-choice').forEach(btn => {
          btn.onclick = () => {
            draft.type = btn.dataset.val;
            if (draft.type === 'cardio'){
              draft.category = 'kardio';
              draft.muscleGroup = 'Kardio';
              draft.bodyPart = null;
              draft.secondsMin = draft.secondsMin && draft.secondsMin >= 60 ? draft.secondsMin : 300;
              draft.secondsMax = draft.secondsMax && draft.secondsMax >= 60 ? draft.secondsMax : 600;
            }
            next();
          };
        });
      }
    });

    if (draft.type === 'cardio'){
      steps.push({
        title: 'Welches Gerät?',
        render: (body, next) => {
          const renderChoices = () => {
            body.innerHTML = `
              <div class="wizard-choice-list">
                ${Object.keys(CARDIO_MACHINES).map(key => `<button class="wizard-choice ${draft.cardioMachine === key ? 'selected' : ''}" data-val="${key}">${CARDIO_MACHINES[key].label}</button>`).join('')}
                ${customCardioMachines().map(m => `<button class="wizard-choice ${draft.cardioMachine === m.id ? 'selected' : ''}" data-val="${m.id}">${esc(m.label)}</button>`).join('')}
                <button class="wizard-choice" id="wizAddCustomCardioMachine">+ Eigenes Gerät hinzufügen</button>
              </div>
            `;
            body.querySelectorAll('.wizard-choice[data-val]').forEach(btn => {
              btn.onclick = () => { draft.cardioMachine = btn.dataset.val; next(); };
            });
            document.getElementById('wizAddCustomCardioMachine').onclick = () => {
              openAddCustomCardioMachinePrompt((newMachine) => {
                draft.cardioMachine = newMachine.id;
                next();
              });
            };
          };
          renderChoices();
        }
      });
    }

    // Körperbereich und Muskelgruppe sind bei Kardio-Übungen irrelevant (Kategorie/Gruppe
    // stehen bereits fest auf 'kardio'/'Kardio', siehe Schritt "Wie wird trainiert?") — beide
    // Schritte entfallen dafür komplett, statt sie mit vorbelegten, nicht änderbaren Werten
    // trotzdem anzuzeigen.
    if (draft.type !== 'cardio'){
      steps.push({
        title: 'Körperbereich',
        render: (body, next) => {
          body.innerHTML = `
            <div class="wizard-choice-list">
              <button class="wizard-choice ${draft.category !== 'unterkoerper' ? 'selected' : ''}" data-val="oberkoerper">Oberkörper</button>
              <button class="wizard-choice ${draft.category === 'unterkoerper' ? 'selected' : ''}" data-val="unterkoerper">Unterkörper</button>
            </div>
          `;
          body.querySelectorAll('.wizard-choice').forEach(btn => {
            btn.onclick = () => { draft.category = btn.dataset.val; next(); };
          });
        }
      });

      steps.push({
        title: 'Muskelgruppe',
        render: (body, next) => {
          body.innerHTML = `
            <div class="wizard-choice-list">
              ${MUSCLE_GROUP_ORDER.filter(g => g !== 'Kardio').map(g => `<button class="wizard-choice ${draft.muscleGroup === g ? 'selected' : ''}" data-val="${g}">${g}</button>`).join('')}
            </div>
          `;
          body.querySelectorAll('.wizard-choice').forEach(btn => {
            btn.onclick = () => {
              draft.muscleGroup = btn.dataset.val;
              // Push/Pull/Legs automatisch ableiten (siehe MUSCLE_GROUP_TO_BODYPART) — für
              // "Arme" bewusst kein Automatismus (Bizeps=Pull, Trizeps=Push, nicht eindeutig),
              // bleibt dann ohne Zuordnung und lässt sich später im Übungen-Editor nachtragen.
              draft.bodyPart = MUSCLE_GROUP_TO_BODYPART[btn.dataset.val] || null;
              next();
            };
          });
        }
      });
    }

    // Nur bei Wiederholungs-Übungen relevant (Zeit- und Kardio-Übungen kennen kein Gewicht).
    if (draft.type === 'reps'){
      steps.push({
        title: 'Gewichtsart',
        render: (body, next) => {
          body.innerHTML = `
            <div class="wizard-choice-list">
              <button class="wizard-choice ${(!draft.assisted && !draft.bodyweightExercise) ? 'selected' : ''}" data-val="normal">Normales Gewicht</button>
              <button class="wizard-choice ${draft.assisted ? 'selected' : ''}" data-val="assisted">Unterstützt (z. B. Klimmzugmaschine)</button>
              <button class="wizard-choice ${draft.bodyweightExercise ? 'selected' : ''}" data-val="bodyweight">Eigenkörpergewicht (z. B. Klimmzüge)</button>
            </div>
          `;
          body.querySelectorAll('.wizard-choice').forEach(btn => {
            btn.onclick = () => {
              draft.assisted = btn.dataset.val === 'assisted';
              draft.bodyweightExercise = btn.dataset.val === 'bodyweight';
              next();
            };
          });
        }
      });
    }

    steps.push({
      title: 'Bild hinzufügen',
      subtitle: 'Optional — kannst du auch später im Übungen-Editor nachtragen.',
      render: (body, next) => {
        body.innerHTML = `
          ${draft.imageData ? `<img src="${draft.imageData}" alt="" style="width:100%; max-height:220px; object-fit:cover; border-radius:12px; margin-bottom:14px;">` : ''}
          <label class="btn btn-ghost" style="display:block; text-align:center; margin-bottom:10px;">
            ${draft.imageData ? 'Anderes Bild wählen' : 'Bild auswählen'}
            <input type="file" accept="image/*" id="wizImageInput" style="display:none;">
          </label>
          <button class="btn btn-primary" id="wizFinish" style="width:100%;">${draft.imageData ? 'Fertig' : 'Später · Fertig'}</button>
        `;
        body.querySelector('#wizImageInput').onchange = async (ev) => {
          const file = ev.target.files && ev.target.files[0];
          if (!file) return;
          try{
            draft.imageData = await downscaleImageFile(file);
            render(); // Schritt neu zeichnen, um Vorschau zu zeigen
          }catch(err){
            appNotice('Bild konnte nicht verarbeitet werden', err.message);
          }
        };
        body.querySelector('#wizFinish').onclick = () => finish();
      }
    });

    return steps;
  }

  async function finish(){
    const newExercise = { ...draft, id: uid() };
    // Intern läuft eine Kardio-Übung als ganz normale Zeit-Übung (type:'time') mit, damit sie
    // die komplette bestehende Zeit-Infrastruktur (Satzerfassung, Rekorde, Diagramme, PDF/
    // Verlauf-Anzeige) unverändert mitnutzt — cardioMachine markiert zusätzlich, dass und mit
    // welchem Gerät zusätzliche Werte (Neigung/Tempo/Widerstand) erfasst werden sollen.
    if (newExercise.type === 'cardio'){
      newExercise.type = 'time';
      if (!newExercise.cardioMachine) newExercise.cardioMachine = 'laufband';
    }
    if (!newExercise.mainMuscle) newExercise.mainMuscle = newExercise.muscleGroup || '';
    plan.exercises.push(newExercise);
    planGroupOpen.add(newExercise.muscleGroup || 'Sonstige');
    await saveJSON('plan', plan);
    closeOverlay();
    afterAdd([newExercise.id]);
    showTopToast(`Erfolgreich hinzugefügt: ${newExercise.name}`);
  }

  function closeOverlay(){
    // Genau so oft poppen, wie dieser Wizard selbst gepusht hat (siehe pushedStates oben) —
    // ein einzelner Pop reichte nur für den allerersten Schritt, bei mehreren besuchten
    // Schritten blieben sonst "Geister"-Einträge im History-Stack zurück (siehe Kommentar bei
    // pushedStates). popOverlayStateIfOpen() unterstützt mehrfaches Aufrufen in Folge bereits
    // (siehe overlaySelfClosingCount-Mechanismus), genau wie beim Schließen mehrerer
    // verschachtelter Popups an anderer Stelle in der App.
    for (let i = 0; i < pushedStates; i++){ popOverlayStateIfOpen(); }
    pushedStates = 0;
    removeOverlayEl();
  }
  function removeOverlayEl(){
    const el = document.getElementById('newExerciseOverlay');
    if (el) el.remove();
  }

  function render(fromPopState){
    const steps = stepsFor();
    if (stepIndex >= steps.length) stepIndex = steps.length - 1;
    const step = steps[stepIndex];

    const existing = document.getElementById('newExerciseOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'add-exercise-overlay centered-overlay';
    overlay.id = 'newExerciseOverlay';
    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:none;">
        <div class="add-exercise-modal-header">
          <div>
            <div class="wizard-progress">Schritt ${stepIndex + 1} von ${steps.length}</div>
            <div class="add-exercise-modal-title">${step.title}</div>
            ${step.subtitle ? `<div class="wizard-subtitle">${step.subtitle}</div>` : ''}
          </div>
          <button class="add-exercise-modal-close" id="newExerciseClose" aria-label="Abbrechen">✕</button>
        </div>
        <div class="new-exercise-modal-body" id="wizardBody"></div>
        ${stepIndex > 0 ? `<div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none;">
          <button class="btn btn-ghost" id="wizBack" style="width:100%;">‹ Zurück</button>
        </div>` : ''}
      </div>
    `;
    document.body.appendChild(overlay);

    // Jeder Wizard-Schritt bekommt seinen eigenen History-Eintrag: Zurück-Taste geht damit
    // erst durch die Schritte zurück, bevor sie ganz aus dem Popup herausführt (statt beim
    // ersten Zurück-Tap direkt zur "Training starten"-Übersicht zu springen). Kommt render()
    // selbst durch einen popstate-Aufruf zustande (fromPopState), wird kein zusätzlicher
    // History-Eintrag gepusht — sonst würde jeder Zurück-Schritt gleichzeitig einen neuen
    // Vorwärts-Eintrag erzeugen.
    if (!fromPopState){
      pushOverlayState(() => {
        pushedStates -= 1;
        if (stepIndex > 0){
          stepIndex -= 1;
          render(true);
        } else {
          removeOverlayEl();
        }
      });
      pushedStates += 1;
    }

    overlay.onclick = (ev) => { if (ev.target === overlay) closeOverlay(); };
    document.getElementById('newExerciseClose').onclick = closeOverlay;
    const backBtn = document.getElementById('wizBack');
    // Ruft NUR history.back() auf, ohne selbst weiter einzugreifen — der bereits registrierte
    // popstate-Handler (siehe pushOverlayState oben) übernimmt das eigentliche Zurückschalten
    // (stepIndex verringern + neu rendern) genauso, wie es auch die Hardware-Zurück-Taste tun
    // würde. BUGFIX: vorher rief dieser Button selbst sowohl popOverlayStateIfOpen() (löst
    // asynchron history.back() aus) ALS AUCH direkt danach render() (löst SYNCHRON erneut
    // pushOverlayState()/history.pushState() aus) auf — dieselbe Race Condition zwischen
    // asynchronem back() und sofort folgendem synchronem pushState(), die schon an anderer
    // Stelle in der App dokumentiert und behoben wurde (siehe z. B. openAddTilePrompt()).
    if (backBtn) backBtn.onclick = () => { history.back(); };

    const body = document.getElementById('wizardBody');
    const next = () => { stepIndex += 1; render(); };
    step.render(body, next);
  }

  render();
}

// Kurzfassung der Planwerte einer Übung für die Karte, z. B. "3 × 8–12 · 40 kg" oder "3 × 30–60 s".
function planExSummary(ex){
  if (ex.type === 'time'){
    if (ex.cardioMachine) return 'Kardio';
    return `${ex.sets} × ${ex.secondsMin ?? 30}–${ex.secondsMax ?? 60} s`;
  }
  const w = Number(ex.weight) > 0 ? ` · ${formatGermanNumber(Number(ex.weight))} kg` : '';
  return `${ex.sets} × ${ex.repsMin}–${ex.repsMax}${w}`;
}
// ⋯-Menü einer Übung in der Übungsliste: Bearbeiten oder Ausblenden (statt direktem ✕, damit
// nichts versehentlich verschwindet).
function openPlanRowMenu(i, onDone){
  const ex = plan.exercises[i];
  if (!ex) return;
  const existing = document.getElementById('planRowMenuOverlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'planRowMenuOverlay';
  overlay.innerHTML = `
    <div class="add-exercise-modal" style="max-height:none;">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">${exerciseNameHTML(ex.name)}</div>
        <button class="add-exercise-modal-close" id="planRowMenuClose" aria-label="Schließen">✕</button>
      </div>
      <div class="new-exercise-modal-body">
        <button class="btn btn-ghost" id="planRowMenuEdit" type="button">Bearbeiten</button>
        <button class="btn btn-ghost pl-danger" id="planRowMenuHide" type="button">Ausblenden</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  pushOverlayState(remove);
  function remove(){ const el = document.getElementById('planRowMenuOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  document.getElementById('planRowMenuClose').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  document.getElementById('planRowMenuEdit').onclick = () => { close(); setTimeout(() => openPlanRowEditPopup(i, onDone), 0); };
  document.getElementById('planRowMenuHide').onclick = async () => { close(); await hideExerciseFromPlan(i); if (onDone) onDone(); };
}
function planCardHTML(ex, i){
  const color = ex.muscleGroup ? muscleGroupColor(ex.muscleGroup) : 'var(--muted)';
  const m = ex.name.match(NAME_TRAILING_PAREN);
  const title = m ? esc(m[1]) : esc(ex.name);
  const hint = EXERCISE_NAME_HINTS[ex.name] || (m ? m[2] : '');
  const fav = isExerciseFavorite(ex.id);
  return `
    <div class="plan-row plan-card" data-i="${i}" data-edit="${i}" role="button" tabindex="0" style="--c:${color}">
      <div class="plan-row-media">
        ${ex.imageData ? `<img class="plan-row-thumb" src="${ex.imageData}" alt="">` : `<span class="plan-row-thumb-fallback">${initials(ex.name)}</span>`}
      </div>
      <div class="plan-card-text">
        <div class="ex-row-name">${title}${hint ? ` <span class="ex-row-hint-inline">${esc(hint)}</span>` : ''}</div>
        <div class="plan-card-sub">${esc(planExSummary(ex))}</div>
      </div>
      <button type="button" class="exercise-fav-btn pl-fav${fav ? ' on' : ''}" data-fav="${ex.id}" aria-label="${fav ? 'Favorit entfernen' : 'Als Favorit markieren'}">${starIconSVG(fav)}</button>
      <button type="button" class="pl-more" data-more="${i}" aria-label="Weitere Aktionen">⋯</button>
    </div>`;
}
function renderPlanEditor(){
  app.innerHTML = `
    ${sdHeaderHTML('Übungen')}
    <div class="ex-all plan-all">
      <label class="pl-search">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input type="search" id="planSearch" placeholder="Übung oder Muskel suchen" value="${(planSearchQuery || '').replace(/"/g,'&quot;')}" autocomplete="off" enterkeyhint="search">
        <button type="button" class="pl-search-clear" id="planSearchClear" aria-label="Suche leeren" ${planSearchQuery ? '' : 'hidden'}>✕</button>
      </label>
      <div id="planRowsContainer"></div>
      <button type="button" class="plan-add-link" id="btnAdd">+ Neue Übung</button>
    </div>
  `;

  function matchesSearch(ex, q){
    if (!q) return true;
    const hay = `${ex.name}${exerciseAliases(ex.name)} ${ex.muscles || ''} ${ex.muscleGroup || ''}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  }

  function renderPlanRows(){
    const container = document.getElementById('planRowsContainer');
    const q = planSearchQuery.trim();
    const all = plan.exercises.map((ex, i) => ({ ex, i }));
    const allGroups = {};
    all.forEach(item => { const g = item.ex.muscleGroup || 'Sonstige'; (allGroups[g] = allGroups[g] || []).push(item); });
    const groupNames = MUSCLE_GROUP_ORDER.filter(g => allGroups[g]);
    Object.keys(allGroups).forEach(g => { if (!groupNames.includes(g)) groupNames.push(g); });
    const hasFav = all.some(({ ex }) => isExerciseFavorite(ex.id));

    const visible = all.filter(({ ex }) => matchesSearch(ex, q));
    const groups = {};
    visible.forEach(item => { const g = item.ex.muscleGroup || 'Sonstige'; (groups[g] = groups[g] || []).push(item); });
    const orderedGroups = groupNames.filter(g => groups[g]);
    const favItems = visible.filter(({ ex }) => isExerciseFavorite(ex.id));

    // Aufklappbare Gruppen (Favoriten immer ganz oben); bei aktiver Suche alle offen.
    // Variante A: alle Gruppen in EINER Karte; Auf-/Zuklappen animiert per Klasse (kein Neuaufbau).
    const accHTML = (key, label, color, items, dotHTML) => {
      const isOpen = q ? true : planGroupOpen.has(key);
      return `
        <div class="pl-group ${isOpen ? 'open' : ''}" style="--c:${color}">
          <button class="pl-group-h" data-group="${esc(key)}" type="button">
            ${dotHTML}<b>${esc(label)}</b><span>${items.length}</span><em class="pl-chev"></em>
          </button>
          <div class="pl-group-b"><div class="pl-group-inner">
            ${items.map(({ ex, i }) => planCardHTML(ex, i)).join('')}
          </div></div>
        </div>`;
    };
    if (!orderedGroups.length){
      container.innerHTML = '<div class="history-empty">Keine Übungen gefunden.</div>';
    } else {
      container.innerHTML = '<div class="pl-groups">' +
        (favItems.length ? accHTML('__favorites__', 'Favoriten', 'var(--accent)', favItems, '<span class="pl-star">★</span>') : '') +
        orderedGroups.map(g => accHTML(g, g, muscleGroupColor(g), groups[g], '<i class="pl-dot"></i>')).join('') + '</div>';
    }

    container.querySelectorAll('.pl-group-h').forEach(btn => {
      btn.onclick = () => {
        const g = btn.dataset.group;
        if (planGroupOpen.has(g)) planGroupOpen.delete(g); else planGroupOpen.add(g);
        btn.parentElement.classList.toggle('open');
      };
    });
    container.querySelectorAll('[data-more]').forEach(btn => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const i = Number(btn.dataset.more);
        openPlanRowMenu(i, renderPlanRows);
      };
    });
    container.querySelectorAll('[data-edit]').forEach(card => {
      const open = () => openPlanRowEditPopup(Number(card.dataset.edit), renderPlanRows);
      card.onclick = open;
      card.onkeydown = (ev) => { if (ev.key === 'Enter') open(); };
    });
    container.querySelectorAll('.plan-row-media').forEach(el => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        const i = Number(el.closest('.plan-row').dataset.i);
        openExerciseImagePopup(plan.exercises[i]);
      };
    });
    container.querySelectorAll('[data-fav]').forEach(btn => {
      btn.onclick = async (ev) => {
        ev.stopPropagation();
        await toggleExerciseFavorite(btn.dataset.fav);
        renderPlanRows();
      };
    });
    container.querySelectorAll('[data-hide]').forEach(btn => {
      btn.onclick = async (ev) => {
        ev.stopPropagation();
        const i = Number(btn.dataset.hide);
        await hideExerciseFromPlan(i);
        renderPlanRows();
      };
    });
  }

  renderPlanRows();

  const planSearchClear = document.getElementById('planSearchClear');
  document.getElementById('planSearch').oninput = (e) => {
    planSearchQuery = e.target.value;
    planSearchClear.hidden = !planSearchQuery;
    renderPlanRows();
  };
  planSearchClear.onclick = (ev) => {
    ev.preventDefault();
    planSearchQuery = '';
    const inp = document.getElementById('planSearch');
    inp.value = '';
    planSearchClear.hidden = true;
    renderPlanRows();
  };
  document.getElementById('btnBack').onclick = async () => { await saveJSON('plan', plan); history.back(); };
  document.getElementById('btnAdd').onclick = () => {
    openNewExerciseModal();
  };
}

