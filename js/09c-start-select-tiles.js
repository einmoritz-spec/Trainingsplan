/* ---------------------------------------------------
   09c-start-select-tiles.js
   ---------------------------------------------------
   Teil 3/3 der ehemals einzelnen 09-start-select.js — reiner Dateigrößen-
   Split ohne inhaltliche Änderung, siehe Kopf von 09a-start-select.js.
   Läuft nach 09a/09b.
   Inhalt: "Kachel hinzufügen"-Dialog, Aufbau eigener Modus-Varianten,
   Muskelgruppen-Reihenfolge (Drag & Drop), renderModeEdit() sowie
   renderFreeSelect() (freie Übungsauswahl).
--------------------------------------------------- */
// replaceParentOverlay=true: Aufruf aus dem "+"-Auswahl-Popup (openAddCategoryOrImportPrompt) —
// dessen History-Eintrag wird direkt per replaceState übernommen, statt ihn per close()
// (history.back(), asynchron) zurückzunehmen und sofort neu zu pushen. Sonst schloss das
// verspätete popstate den frisch geöffneten Wizard gleich wieder ("+ Kategorie hinzufügen"
// tat scheinbar nichts).
function openAddTilePrompt(replaceParentOverlay){
  const hidden = START_TILE_IDS.filter(id => id !== 'frei' && isStartTileHidden(id));
  const canCreateCustom = customCategories().length < MAX_CUSTOM_CATEGORIES;
  if (!hidden.length && !canCreateCustom){
    if (replaceParentOverlay){ overlaySelfClosingCount += 1; history.back(); }
    appNotice('Es sind bereits alle möglichen Kategorien vorhanden');
    return;
  }

  // WICHTIG: Der komplette Wizard (Schritt 1 + Schritt 2) teilt sich EINEN einzigen
  // History-Eintrag (einmal pushOverlayState() beim allerersten Öffnen). Schritt 1 → 2
  // wechselt NUR den Inhalt des Overlays (removeOverlay() + neues innerHTML), OHNE dabei
  // selbst nochmal history.back()/pushState() aufzurufen — das vorherige Verhalten (jeder
  // Schritt pusht/poppt seinen eigenen Eintrag) führte zu einer Race Condition zwischen dem
  // asynchronen history.back() und dem direkt danach folgenden pushState(), wodurch der
  // History-Stack durcheinandergeriet und "Speichern" in Schritt 2 nicht mehr zuverlässig
  // zur aktualisierten Kachel-Ansicht zurückfand.
  function removeOverlay(){
    const el = document.getElementById('addTileOverlay');
    if (el) el.remove();
  }
  function closeWizard(){
    popOverlayStateIfOpen();
    removeOverlay();
  }

  function renderStep1(){
    removeOverlay();
    const overlay = document.createElement('div');
    overlay.className = 'add-exercise-overlay centered-overlay';
    overlay.id = 'addTileOverlay';
    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:none;">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">Kachel hinzufügen</div>
          <button class="add-exercise-modal-close" id="addTileClose" aria-label="Abbrechen">✕</button>
        </div>
        <div class="new-exercise-modal-body">
          <div class="wizard-choice-list">
            ${hidden.map(id => `<button class="wizard-choice" data-add-tile="${id}">${modeDisplayLabelHTML(id)}</button>`).join('')}
            ${canCreateCustom ? `<button class="wizard-choice" id="addTileCustomNew">+ Neue Kategorie erstellen</button>` : ''}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById('addTileClose').onclick = closeWizard;
    const customNewBtn = document.getElementById('addTileCustomNew');
    if (customNewBtn) customNewBtn.onclick = renderStepCustomName;
    overlay.querySelectorAll('[data-add-tile]').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.addTile;
        // Bei "Unterkörper" ist eine Pool-Auswahl redundant: Unterkörper- und Legs-Übungen
        // sind praktisch dieselbe Menge (siehe Push/Pull/Legs-Zuordnung), Push/Pull/Ganzkörper/
        // Oberkörper würden hier ohnehin nie sinnvoll gewählt — daher direkt mit dem
        // naheliegenden "Nur Unterkörper-Übungen"-Filter anlegen, ohne zweiten Schritt.
        if (id === 'unterkoerper'){
          if (plan.startTileHidden) delete plan.startTileHidden[id];
          if (!plan.modeSettings) plan.modeSettings = {};
          if (!plan.modeSettings[id]) plan.modeSettings[id] = {};
          plan.modeSettings[id].poolFilter = 'unterkoerper';
          await saveJSON('plan', plan);
          closeWizard();
          renderStartSelect();
          return;
        }
        renderStep2(id);
      };
    });
    overlay.onclick = (ev) => { if (ev.target === overlay) closeWizard(); };
  }

  // Zwischenschritt nur für komplett neue Custom-Kategorien: Name eingeben, bevor es mit dem
  // normalen Übungspool-Schritt (renderStep2) weitergeht. Die id wird hier bereits final
  // generiert (uid()-basiert wie überall sonst in der App) und in plan.customCategories
  // eingetragen — falls die Person danach doch abbricht, bleibt eine Kategorie ohne Pool-
  // Filter zurück, das ist unkritisch (poolFilter fällt dann auf 'all' zurück, siehe
  // modePoolFilter()).
  function renderStepCustomName(){
    removeOverlay();
    const overlay = document.createElement('div');
    overlay.className = 'add-exercise-overlay centered-overlay';
    overlay.id = 'addTileOverlay';
    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:none;">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">Neue Kategorie</div>
          <button class="add-exercise-modal-close" id="addTileClose3" aria-label="Abbrechen">✕</button>
        </div>
        <div class="new-exercise-modal-body">
          <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:6px;">Name</label>
          <input type="text" id="addTileCustomNameInput" placeholder="z. B. Push, Cardio, Arme" style="width:100%; padding:12px; border-radius:8px; border:1px solid var(--border); background:var(--surface-2); color:var(--text); font-size:16px;">
        </div>
        <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none; gap:10px;">
          <button class="btn btn-ghost" id="addTileBack3" style="flex:1;">‹ Zurück</button>
          <button class="btn btn-primary" id="addTileCustomNext" style="flex:1;">Weiter</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const input = document.getElementById('addTileCustomNameInput');
    input.focus();
    document.getElementById('addTileClose3').onclick = closeWizard;
    document.getElementById('addTileBack3').onclick = renderStep1;
    const submit = async () => {
      const name = input.value.trim();
      if (!name){ appNotice('Bitte einen Namen eintragen'); return; }
      const id = 'custom-' + uid();
      if (!plan.customCategories) plan.customCategories = [];
      plan.customCategories.push({ id, label: name });
      await saveJSON('plan', plan);
      renderStep2(id);
    };
    input.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); input.blur(); submit(); } };
    document.getElementById('addTileCustomNext').onclick = submit;
    overlay.onclick = (ev) => { if (ev.target === overlay) closeWizard(); };
  }

  // Zweiter Schritt: Übungspool für die neu hinzugefügte Kachel direkt mit auswählen —
  // dasselbe Optionsset wie im bestehenden Kategorie-Bearbeiten-Popup (openModeSettingsPrompt),
  // hier aber gleich beim Anlegen statt erst danach separat per Long-Press erreichbar. Bei
  // "Oberkörper" werden nur die drei tatsächlich sinnvollen Optionen gezeigt (Unterkörper/
  // Legs/Ganzkörper würden dort nie gewählt) — "Ganzkörper" und neue Custom-Kategorien
  // behalten die volle Auswahl, da dort jede Kombination denkbar ist.
  function renderStep2(id){
    removeOverlay();
    const overlay = document.createElement('div');
    overlay.className = 'add-exercise-overlay centered-overlay';
    overlay.id = 'addTileOverlay';
    const allPoolOptions = [
      { value: 'all', label: 'Alle Übungen' },
      { value: 'oberkoerper', label: 'Nur Oberkörper-Übungen' },
      { value: 'unterkoerper', label: 'Nur Unterkörper-Übungen' },
      { value: 'push', label: 'Nur Push-Übungen' },
      { value: 'pull', label: 'Nur Pull-Übungen' },
      { value: 'legs', label: 'Nur Legs-Übungen (Beine + unterer Rücken)' },
    ];
    const poolOptions = id === 'oberkoerper'
      ? [
          { value: 'oberkoerper', label: 'Alle Oberkörper-Übungen' },
          { value: 'push', label: 'Nur Push-Übungen' },
          { value: 'pull', label: 'Nur Pull-Übungen' },
        ]
      : allPoolOptions;
    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:none;">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">Übungen zur Auswahl</div>
          <button class="add-exercise-modal-close" id="addTileClose2" aria-label="Abbrechen">✕</button>
        </div>
        <div class="new-exercise-modal-body">
          <div class="wizard-choice-list">
            ${poolOptions.map(o => `<button class="wizard-choice" data-add-tile-pool="${o.value}">${o.label}</button>`).join('')}
          </div>
        </div>
        <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none;">
          <button class="btn btn-ghost" id="addTileBack" style="width:100%;">‹ Zurück</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById('addTileClose2').onclick = closeWizard;
    document.getElementById('addTileBack').onclick = renderStep1;
    overlay.querySelectorAll('[data-add-tile-pool]').forEach(btn => {
      btn.onclick = async () => {
        if (plan.startTileHidden) delete plan.startTileHidden[id];
        if (!plan.modeSettings) plan.modeSettings = {};
        if (!plan.modeSettings[id]) plan.modeSettings[id] = {};
        plan.modeSettings[id].poolFilter = btn.dataset.addTilePool;
        await saveJSON('plan', plan);
        closeWizard();
        renderStartSelect();
      };
    });
    overlay.onclick = (ev) => { if (ev.target === overlay) closeWizard(); };
  }

  if (replaceParentOverlay){
    overlayCloseStack.push(closeWizard);
    history.replaceState({ view: '__overlay__', params: {} }, '', '');
  } else {
    pushOverlayState(closeWizard);
  }
  renderStep1();
}

let modeEditData = null; // { A: {selected:Set, order:[]}, B: {selected:Set, order:[]} }
let modeEditTab = 'A';

function buildModeEditVariant(ids, mode){
  const poolFilter = modePoolFilter(mode);
  const isBodyPartFilter = (poolFilter === 'push' || poolFilter === 'pull' || poolFilter === 'legs');
  const pool = poolFilter === 'all'
    ? plan.exercises
    : isBodyPartFilter
      ? plan.exercises.filter(e => e.bodyPart === poolFilter)
      : plan.exercises.filter(e => e.category === poolFilter);
  const allIds = new Set(pool.map(e => e.id));
  const ungrouped = (poolFilter === 'oberkoerper' || poolFilter === 'unterkoerper' || isBodyPartFilter);
  const savedOrder = ids.filter(id => allIds.has(id));
  const groups = {};

  if (ungrouped){
    const muscleGroupIndex = g => {
      const i = MUSCLE_GROUP_ORDER.indexOf(g);
      return i === -1 ? MUSCLE_GROUP_ORDER.length : i;
    };
    const defaultSortedIds = [...pool].sort((a, b) => muscleGroupIndex(a.muscleGroup) - muscleGroupIndex(b.muscleGroup)).map(e => e.id);
    if (savedOrder.length){
      // Es existiert bereits eine eigene, ggf. quer über Muskelgruppen gemischte Reihenfolge
      // (z. B. durch Drag&Drop entstanden) — die bleibt beim erneuten Öffnen exakt erhalten,
      // statt wieder strikt nach Muskelgruppe sortiert zu werden. Noch nicht ausgewählte
      // Übungen (zum Stöbern/Hinzufügen) werden dahinter nach Muskelgruppe sortiert angehängt.
      const remaining = defaultSortedIds.filter(id => !savedOrder.includes(id));
      groups._all = [...savedOrder, ...remaining];
    } else {
      // Noch keine eigene Auswahl getroffen: die aktuelle Standard-Reihenfolge (nach
      // Muskelgruppe sortiert) dient als Ausgangspunkt.
      groups._all = defaultSortedIds;
    }
  } else {
    pool.forEach(ex => {
      const g = ex.muscleGroup || 'Sonstige';
      (groups[g] = groups[g] || []).push(ex.id);
    });
    // bereits gespeicherte Reihenfolge innerhalb jeder Muskelgruppen-Sektion respektieren
    Object.keys(groups).forEach(g => {
      groups[g].sort((a, b) => {
        const ia = savedOrder.indexOf(a), ib = savedOrder.indexOf(b);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    });
  }

  return {
    selected: new Set(savedOrder),
    // Trainings-Reihenfolge der ausgewählten Übungen (nur bei gruppierter Ansicht genutzt):
    // wird oben als eigene, flache Liste "Ausgewählt" gezeigt und dort per Long-Press-Drag
    // quer über alle Muskelgruppen sortiert — statt die Auswahl in den Akkordeons zu verstecken.
    order: savedOrder.slice(),
    groups,
    ungrouped
  };
}

let modeGroupOpen = new Set();

// Ermittelt die vollständige Reihenfolge aller Muskelgruppen für einen Modus: die zuletzt
// gespeicherte, per Drag angepasste Reihenfolge (plan.modeSettings[mode].groupOrder), ergänzt
// um eventuell neue Gruppen aus MUSCLE_GROUP_ORDER, die darin noch fehlen (am Ende angehängt).
function fullGroupOrder(mode){
  const stored = plan.modeSettings && plan.modeSettings[mode] && Array.isArray(plan.modeSettings[mode].groupOrder)
    ? plan.modeSettings[mode].groupOrder : null;
  const base = (stored && stored.length) ? stored.slice() : MUSCLE_GROUP_ORDER.slice();
  MUSCLE_GROUP_ORDER.forEach(g => { if (!base.includes(g)) base.push(g); });
  return base;
}

// ---------- Umsortieren per Gedrückthalten in senkrechten Listen ----------
// Gegenstück zu wireThumbDrag() (Kachelleiste im laufenden Training) mit demselben Gefühl:
// gleiche Vibration (thumbHaptic()), gleiche Wechselschwelle (thumbInsertIndex()), Zielmulde im
// Stil „Weich", automatisches Weiterscrollen am Rand und weiches Ablegen.
let activeListDrag = null;

// Hebt `el` aus der Liste `els` (Geschwister in Anzeige-Reihenfolge) heraus. `fingerY` ist die
// Fingerposition beim Anheben, `baseOffset` gleicht einen Versatz aus, falls die Liste dabei neu
// aufgebaut wurde. Höhen und Abstände werden gemessen, weil sie je nach Stil verschieden sind.
function startListDrag(els, el, fingerY, baseOffset = 0){
  const EDGE_SCROLL_PX = 90;        // Randzone oben/unten, ab der die Seite mitscrollt
  const EDGE_SCROLL_MAX_SPEED = 14; // px pro Frame direkt an der Kante
  const parent = el.parentElement;
  const from = els.indexOf(el);
  let target = from;
  let lastY = fingerY;
  let moved = false;
  let frameId = null;

  parent.classList.add('row-drag-list'); // Bezugspunkt für offsetTop und die Mulde
  // offsetTop/offsetHeight statt getBoundingClientRect(): unabhängig von Transforms und Scrollen.
  const metrics = els.map(t => ({ top: t.offsetTop, height: t.offsetHeight }));
  const own = metrics[from];
  const gap = els.length > 1 ? metrics[1].top - metrics[0].top - metrics[0].height : 0;
  const slotTop = k => k > from ? metrics[k].top + metrics[k].height - own.height : metrics[k].top;
  const slotCenters = metrics.map((m, k) => slotTop(k) + own.height / 2);
  const startScroll = window.scrollY;

  let slotEl = null;
  if (isSoftStyle()){
    slotEl = document.createElement('span');
    slotEl.className = 'row-slot';
    slotEl.setAttribute('aria-hidden', 'true');
    slotEl.style.cssText = `left:${el.offsetLeft}px; width:${el.offsetWidth}px; height:${own.height}px; top:${own.top}px;`;
    parent.appendChild(slotEl);
  }
  el.classList.add('row-lifted');
  el.style.zIndex = 5;
  el.style.transition = 'transform .1s ease';
  el.style.transform = `translateY(${baseOffset}px) scale(1.03)`;
  els.forEach(t => { if (t !== el) t.style.transition = 'transform .18s ease'; });
  thumbHaptic('lift');

  const update = () => {
    const dy = lastY - fingerY + window.scrollY - startScroll + baseOffset;
    el.style.transform = `translateY(${dy}px) scale(1.03)`;
    const next = thumbInsertIndex(slotCenters, slotCenters[from] + dy, target, 0.6);
    if (next === target) return;
    target = next;
    thumbHaptic('tick');
    if (slotEl) slotEl.style.top = `${slotTop(target)}px`;
    els.forEach((t, i) => {
      if (i === from) return;
      let offset = 0;
      if (i > from && i <= target) offset = -(own.height + gap);
      else if (i < from && i >= target) offset = own.height + gap;
      t.style.transform = offset ? `translateY(${offset}px)` : '';
    });
  };

  // Scrollt nur so weit, wie die Liste selbst reicht — sonst liefe die Seite beim Ziehen ans
  // Ende von „Ausgewählt" einfach in „Alle Übungen" weiter.
  const autoScroll = () => {
    if (!el.isConnected){ finish(); return; }
    const parentTop = parent.getBoundingClientRect().top;
    const last = metrics[metrics.length - 1];
    let speed = 0;
    if (lastY < EDGE_SCROLL_PX && parentTop + metrics[0].top < EDGE_SCROLL_PX){
      speed = -Math.min(1, (EDGE_SCROLL_PX - lastY) / EDGE_SCROLL_PX);
    } else if (lastY > innerHeight - EDGE_SCROLL_PX && parentTop + last.top + last.height > innerHeight - EDGE_SCROLL_PX / 2){
      speed = Math.min(1, (lastY - innerHeight + EDGE_SCROLL_PX) / EDGE_SCROLL_PX);
    }
    if (speed){
      const before = window.scrollY;
      window.scrollBy(0, speed * EDGE_SCROLL_MAX_SPEED);
      if (window.scrollY !== before) update();
    }
    frameId = requestAnimationFrame(autoScroll);
  };

  const finish = () => {
    cancelAnimationFrame(frameId);
    if (slotEl) slotEl.remove();
    parent.classList.remove('row-drag-list');
    el.classList.remove('row-lifted');
    els.forEach(t => { t.style.transform = ''; t.style.transition = ''; t.style.zIndex = ''; });
    if (activeListDrag === drag) activeListDrag = null;
  };

  const drag = {
    el,
    move(y){
      lastY = y;
      if (!moved){
        moved = true;
        el.style.transition = 'none';
        frameId = requestAnimationFrame(autoScroll);
      }
      update();
    },
    // Beendet das Ziehen und meldet Start- und Zielplatz sowie die letzte sichtbare Position.
    drop(){
      const rect = el.getBoundingClientRect();
      finish();
      thumbHaptic('drop');
      return { from, to: target, rect };
    },
    cancel: finish
  };
  activeListDrag = drag;
  return drag;
}

// Lässt die abgelegte Zeile von der Fingerposition weich in ihren Platz gleiten.
function settleDroppedRow(el, fromRect){
  if (!el || !el.animate) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dy = fromRect.top + fromRect.height / 2 - (el.getBoundingClientRect().top + el.offsetHeight / 2);
  el.animate([
    { transform: `translateY(${dy}px) scale(1.03)`, zIndex: 5 },
    { transform: 'scale(.99)', zIndex: 5, offset: .7 },
    { transform: 'none', zIndex: 5 }
  ], { duration: 240, easing: 'cubic-bezier(.3,.7,.2,1)' });
}

// Überträgt eine Verschiebung in der sichtbaren Liste auf `arr`, das zusätzlich ausgeblendete
// Einträge enthalten kann (Suche aktiv, gelöschte Übung).
function moveVisibleItem(arr, visibleIds, from, to){
  if (from === to) return;
  const id = visibleIds[from], neighbour = visibleIds[to];
  arr.splice(arr.indexOf(id), 1);
  arr.splice(arr.indexOf(neighbour) + (to > from ? 1 : 0), 0, id);
}

// Tippen, Scrollen und Verschieben auf einer Übungszeile. opts:
//   siblings: () => Zeilen, zwischen denen verschoben wird (leer = nicht verschiebbar)
//   manualScroll: true, wenn die Zeile touch-action:none hat und das Scrollen hier passiert
//   onTap: () => void, onDrop: (visibleIds, from, to) => void (baut die Liste neu auf)
//   findRow: () => Zeile nach dem Neuaufbau
function wireRowReorder(el, opts){
  const LONG_PRESS_MS = 350;
  const MOVE_CANCEL_PX = 18;
  let drag = null;

  // Ohne das übernähme der Browser bei touch-action:pan-y die Bewegung als Scrollen und bräche
  // das Ziehen ab (preventDefault() auf pointermove verhindert das nicht).
  el.addEventListener('touchmove', (ev) => { if (drag && ev.cancelable) ev.preventDefault(); }, { passive: false });

  el.addEventListener('pointerdown', (e) => {
    if (activeListDrag && activeListDrag.el.isConnected) return; // zweiter Finger
    const startX = e.clientX, startY = e.clientY;
    let lastY = startY;
    let scrolling = false;

    const timer = setTimeout(() => {
      const els = opts.siblings();
      if (!els.includes(el)) return;
      try{ el.setPointerCapture(e.pointerId); }catch(err){}
      drag = startListDrag(els, el, lastY);
    }, LONG_PRESS_MS);

    const onMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dyStep = ev.clientY - lastY;
      lastY = ev.clientY;
      if (drag){ ev.preventDefault(); drag.move(ev.clientY); return; }
      if (!scrolling && (Math.abs(ev.clientX - startX) > MOVE_CANCEL_PX || Math.abs(ev.clientY - startY) > MOVE_CANCEL_PX)){
        scrolling = true;
        clearTimeout(timer);
      }
      if (scrolling && opts.manualScroll) window.scrollBy(0, -dyStep);
    };
    const stop = () => {
      clearTimeout(timer);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
    };
    const onUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      if (drag){
        const ids = opts.siblings().map(t => t.dataset.id);
        const { from, to, rect } = drag.drop();
        drag = null;
        if (from !== to) opts.onDrop(ids, from, to);
        settleDroppedRow(opts.findRow(), rect);
      } else if (!scrolling){
        opts.onTap();
      }
    };
    const onCancel = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      if (drag){ drag.cancel(); drag = null; }
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
  });
}

// Dasselbe für Muskelgruppen-Akkordeons (Kopfzeilen), eine Ebene höher.
// Sobald der Long-Press greift, werden ALLE Gruppen eingeklappt und der Container neu gerendert;
// danach wird per window-weiten Pointer-Listenern weitergezogen (unabhängig von den beim
// Neu-Rendern ausgetauschten DOM-Knoten). Ein einfaches Antippen ohne Halten klappt die Gruppe
// wie gewohnt auf/zu.
// Auch für die Statistik-Liste der Übungsdetailseite (dort mit eigenem groupSelector).
// opts: { openSet: Set<string>, rerender: () => void, commitOrder: (newVisibleOrder: string[]) => void,
//         groupSelector?: string }
function wireMuscleGroupReorder(containerSelector, opts){
  const LONG_PRESS_MS = 350;
  const MOVE_CANCEL_PX = 18;
  const container = document.querySelector(containerSelector);
  if (!container) return;
  // Die Gruppen liegen gesammelt in .mg-list (im Stil „Weich“ eine Karte), siehe renderRows().
  const groupSelector = opts.groupSelector || ':scope > .mg-list > .muscle-group';
  const groupEls = () => Array.from(container.querySelectorAll(groupSelector));
  const findGroup = g => {
    const header = container.querySelector(`.muscle-group-header[data-group="${CSS.escape(g)}"]`);
    return header ? header.closest('.muscle-group') : null;
  };

  container.querySelectorAll(`${groupSelector} > .muscle-group-header`).forEach(header => {
    const group = header.dataset.group;

    header.addEventListener('pointerdown', (e) => {
      if (activeListDrag && activeListDrag.el.isConnected) return; // zweiter Finger
      const startX = e.clientX, startY = e.clientY;
      let lastY = startY;
      let scrolling = false;
      let drag = null;

      const timer = setTimeout(() => {
        if (!header.isConnected) return;
        const oldTop = header.getBoundingClientRect().top;
        opts.openSet.clear();
        opts.rerender();
        const el = findGroup(group);
        if (!el) return;
        // Durch das Einklappen rutscht die Kopfzeile: unter dem Finger halten, erst per
        // Scrollen, einen Rest (Seitenanfang/-ende) über den Startversatz.
        window.scrollBy(0, el.getBoundingClientRect().top - oldTop);
        drag = startListDrag(groupEls(), el, lastY, oldTop - el.getBoundingClientRect().top);
      }, LONG_PRESS_MS);

      const onMove = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const dyStep = ev.clientY - lastY;
        lastY = ev.clientY;
        if (drag){ ev.preventDefault(); drag.move(ev.clientY); return; }
        if (!scrolling && (Math.abs(ev.clientX - startX) > MOVE_CANCEL_PX || Math.abs(ev.clientY - startY) > MOVE_CANCEL_PX)){
          scrolling = true;
          clearTimeout(timer);
        }
        if (scrolling) window.scrollBy(0, -dyStep);
      };
      const stop = () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
      };
      const onUp = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        stop();
        if (drag){
          const order = groupEls().map(g => g.querySelector('.muscle-group-header').dataset.group);
          const { from, to, rect } = drag.drop();
          if (from !== to){
            moveVisibleItem(order, order.slice(), from, to);
            opts.commitOrder(order);
          }
          settleDroppedRow(findGroup(group), rect);
        } else if (!scrolling){
          if (opts.openSet.has(group)) opts.openSet.delete(group); else opts.openSet.add(group);
          opts.rerender();
        }
      };
      const onCancel = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        stop();
        if (drag) drag.cancel();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  });
}

function renderModeEdit(mode, startTab){
  const collapsed = isSplitCollapsed(mode);
  modeEditTab = (!collapsed && startTab === 'B') ? 'B' : 'A';
  modeGroupOpen = new Set();
  modeEditData = {
    A: buildModeEditVariant(getModeExerciseIds(mode, 'A'), mode),
    B: buildModeEditVariant(getModeExerciseIds(mode, 'B'), mode)
  };
  // Reihenfolge der Muskelgruppen-Akkordeons — gilt gemeinsam für Split A und B (welche
  // Muskelgruppe zuerst trainiert wird, ist eine Eigenschaft der Kategorie, nicht des
  // einzelnen Splits) und lässt sich per Long-Press-Drag auf den Akkordeon-Kopfzeilen
  // verändern (siehe wireMuscleGroupReorder unten); wird bei jeder Änderung sofort gespeichert
  // (siehe persistModeEdit() unten — es gibt bewusst keinen "Speichern"-Button mehr).
  let groupOrder = fullGroupOrder(mode);
  const label = modeDisplayLabelHTML(mode);

  app.innerHTML = `
    ${sdHeaderHTML(`${label} bearbeiten`)}
    ${collapsed ? '' : `
    <div class="period-row" id="modeEditTabs">
      <button class="period-btn ${modeEditTab === 'A' ? 'active' : ''}" data-tab="A">Split A</button>
      <button class="period-btn ${modeEditTab === 'B' ? 'active' : ''}" data-tab="B">Split B</button>
    </div>
    `}
    <div id="modeEditRows"></div>
    <button class="btn btn-ghost" id="btnModeAddExercise" style="margin:6px 0 12px;">+ Übung hinzufügen</button>
  `;

  // Speichert den aktuellen Bearbeitungsstand (Auswahl, Reihenfolge je Split, Reihenfolge der
  // Muskelgruppen) SOFORT in plan — wird nach jeder einzelnen Änderung aufgerufen (Häkchen
  // setzen/entfernen, Übung per Drag verschieben, Muskelgruppen umsortieren), statt wie früher
  // gesammelt über einen "Speichern"-Button am Ende.
  // Reihenfolge = die Anzeige-Reihenfolge in diesem Bearbeiten-Screen (nach der aktuellen
  // Muskelgruppen-Reihenfolge sortiert, innerhalb einer Gruppe zusätzlich per Drag manuell
  // anpassbar) — genau diese Reihenfolge soll später auch im Training gelten, nicht die
  // Reihenfolge, in der die Häkchen gesetzt wurden.
  // Die Schreibvorgänge laufen bewusst nacheinander (modeEditSaveChain) statt parallel: bei
  // schnellen Folge-Taps würden sonst mehrere saveJSON('plan', ...)-Aufrufe gleichzeitig laufen,
  // und ein älterer, langsamerer Schreibvorgang könnte einen neueren überschreiben.
  let modeEditSaveChain = Promise.resolve();
  function persistModeEdit(){
    if (!plan.modeLists) plan.modeLists = {};
    if (!plan.modeSettings) plan.modeSettings = {};
    if (!plan.modeSettings[mode]) plan.modeSettings[mode] = {};
    plan.modeSettings[mode].groupOrder = groupOrder.slice();
    const flatten = state => {
      if (state.ungrouped){
        return (state.groups._all || []).filter(id => state.selected.has(id));
      }
      return state.order.filter(id => state.selected.has(id));
    };
    plan.modeLists[mode] = {
      A: flatten(modeEditData.A),
      B: flatten(modeEditData.B)
    };
    modeEditSaveChain = modeEditSaveChain
      .then(() => saveJSON('plan', plan))
      .catch(() => { /* ein fehlgeschlagener Schreibvorgang darf die Kette nicht blockieren */ });
    return modeEditSaveChain;
  }

  function renderTabs(){
    document.querySelectorAll('#modeEditTabs .period-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === modeEditTab);
    });
  }

  function orderedGroupNames(groups){
    const ordered = groupOrder.filter(g => groups[g] && groups[g].length);
    Object.keys(groups).forEach(g => { if (groups[g] && groups[g].length && !ordered.includes(g)) ordered.push(g); });
    return ordered;
  }

  function itemRowHTML(id, g, state){
    const ex = plan.exercises.find(e => e.id === id);
    if (!ex) return '';
    const img = ex.imageData;
    const muscleLabel = ex.mainMuscle || ex.muscleGroup || '';
    return `
      <div class="free-row ${state.selected.has(id) ? 'checked' : ''}" data-id="${id}" data-group="${g}">
        <div class="free-row-check">✓</div>
        <div class="free-row-media">
          ${img ? `<img class="free-row-thumb" src="${img}" alt="">` : `<span class="free-row-thumb-fallback">${initials(ex.name)}</span>`}
        </div>
        <div class="free-row-mid">
          <div class="free-row-name">${exerciseNameHTML(ex.name)}</div>
          <div class="free-row-muscle">${muscleLabel}</div>
        </div>
      </div>
    `;
  }

  function renderRows(){
    const state = modeEditData[modeEditTab];
    const container = document.getElementById('modeEditRows');

    if (state.ungrouped){
      const ids = state.groups._all || [];
      if (!ids.length){
        container.innerHTML = '<div class="history-empty">Noch keine Übungen im Plan.</div>';
        return;
      }
      container.innerHTML = ids.map(id => itemRowHTML(id, '_all', state)).join('');
      wireModeRowDrag(state);
      return;
    }

    const groupNames = orderedGroupNames(state.groups);
    if (!groupNames.length){
      container.innerHTML = '<div class="history-empty">Noch keine Übungen im Plan.</div>';
      return;
    }
    const selIds = state.order.filter(id => state.selected.has(id) && plan.exercises.some(e => e.id === id));
    const selHTML = selIds.length ? `
      <div class="mode-sel-head">Ausgewählt · ${selIds.length}</div>
      <div class="mode-sel-list">${selIds.map(id => itemRowHTML(id, '_sel', state)).join('')}</div>
      <div class="mode-sel-head">Alle Übungen</div>
    ` : '';
    container.innerHTML = selHTML + '<div class="mg-list">' + groupNames.map(g => {
      const ids = state.groups[g];
      const isOpen = modeGroupOpen.has(g);
      const selCount = ids.filter(id => state.selected.has(id)).length;
      const itemsHTML = ids.map(id => itemRowHTML(id, g, state)).join('');
      return `
        <div class="muscle-group">
          <button class="muscle-group-header" data-group="${g}" type="button">
            <span class="mg-name">${g}</span>
            <span class="mg-meta">${selCount ? selCount + '/' : ''}${ids.length} Übung${ids.length === 1 ? '' : 'en'} <span class="mg-arrow">${isOpen ? '▾' : '▸'}</span></span>
          </button>
          <div class="muscle-group-body" style="display:${isOpen ? 'block' : 'none'}">
            ${itemsHTML}
          </div>
        </div>
      `;
    }).join('') + '</div>';

    wireMuscleGroupReorder('#modeEditRows', {
      openSet: modeGroupOpen,
      rerender: renderRows,
      commitOrder: (newVisibleOrder) => {
        groupOrder = [...newVisibleOrder, ...groupOrder.filter(g => !newVisibleOrder.includes(g))];
        persistModeEdit();
        renderRows();
      }
    });

    wireModeRowDrag(state);
  }

  function wireModeRowDrag(state){
    const rowsOf = group => Array.from(document.querySelectorAll(`#modeEditRows .free-row[data-group="${CSS.escape(group)}"]`));

    document.querySelectorAll('#modeEditRows .free-row').forEach(el => {
      const group = el.dataset.group;
      const id = el.dataset.id;
      // Sortieren nur dort, wo die Reihenfolge tatsächlich zählt: flache Liste (ungruppiert)
      // bzw. oben in "Ausgewählt" — in den Akkordeons wird nur an-/abgewählt.
      const draggable = state.ungrouped || group === '_sel';
      wireRowReorder(el, {
        manualScroll: true, // touch-action:none, siehe #modeEditRows .free-row in styles.css
        siblings: () => draggable ? rowsOf(group) : [],
        findRow: () => rowsOf(group).find(t => t.dataset.id === id),
        onDrop: (visibleIds, from, to) => {
          moveVisibleItem(group === '_sel' ? state.order : state.groups[group], visibleIds, from, to);
          persistModeEdit();
          renderRows();
        },
        onTap: () => {
          state.order = state.order.filter(x => x !== id);
          if (state.selected.has(id)){
            state.selected.delete(id);
          } else {
            state.selected.add(id);
            state.order.push(id);
          }
          persistModeEdit();
          renderRows();
        }
      });
    });
  }
  renderRows();

  document.querySelectorAll('#modeEditTabs .period-btn').forEach(btn => {
    btn.onclick = () => {
      modeEditTab = btn.dataset.tab;
      renderTabs();
      renderRows();
    };
  });

  document.getElementById('btnBack').onclick = () => history.back();

  // Gleicher Wizard wie in der Übungen-Übersicht (inkl. "Aus Vorlagen wählen"); neu angelegte
  // Übungen landen direkt ausgewählt am Ende des gerade offenen Splits.
  document.getElementById('btnModeAddExercise').onclick = () => {
    openNewExerciseModal(async (ids) => {
      const tab = modeEditTab;
      await persistModeEdit(); // aktuellen Stand sicher als {A,B}-Objekt in plan.modeLists
      const current = getModeExerciseIds(mode, tab);
      // nur Übungen, die in den Übungspool dieser Kategorie passen
      const poolIds = buildModeEditVariant([...current, ...(ids || [])], mode).selected;
      const add = (ids || []).filter(id => poolIds.has(id) && !current.includes(id));
      plan.modeLists[mode][tab] = [...current, ...add];
      await saveJSON('plan', plan);
      renderModeEdit(mode, tab);
    });
  };
}

let freeGroups = null;
let freeGroupOpen = new Set();

function renderFreeSelect(){
  freeSelected = new Set();
  freeGroupOpen = new Set();
  let freeSearchQuery = '';
  const groups = {};
  plan.exercises.forEach(ex => {
    const g = ex.muscleGroup || 'Sonstige';
    (groups[g] = groups[g] || []).push(ex.id);
  });
  freeGroups = groups;
  // Reihenfolge der Muskelgruppen-Akkordeons für diese Auswahl — per Long-Press-Drag auf den
  // Kopfzeilen veränderbar (siehe wireMuscleGroupReorder); gilt nur für dieses eine freie
  // Training und startet immer wieder bei der Standardreihenfolge (kein Speichern über
  // einzelne "Frei"-Trainings hinweg nötig, wie bei der Übungsauswahl selbst auch).
  let freeGroupOrder = MUSCLE_GROUP_ORDER.slice();

  app.innerHTML = `
    ${sdHeaderHTML('Übungen wählen')}
    <input type="text" id="freeSearch" class="plan-search" placeholder="Übung oder Muskel suchen…" style="margin-bottom:14px;">
    <div id="freeRows"></div>
    <button class="btn btn-primary" id="btnGo" style="margin-top:8px;">Los geht's</button>
  `;

  function matchesFreeSearch(ex){
    if (!freeSearchQuery.trim()) return true;
    const hay = `${ex.name}${exerciseAliases(ex.name)} ${ex.mainMuscle || ''} ${ex.muscleGroup || ''}`.toLowerCase();
    return hay.includes(freeSearchQuery.trim().toLowerCase());
  }

  function orderedGroupNames(){
    const ordered = freeGroupOrder.filter(g => freeGroups[g]);
    Object.keys(freeGroups).forEach(g => { if (!ordered.includes(g)) ordered.push(g); });
    return ordered;
  }

  function renderRows(){
    const container = document.getElementById('freeRows');
    const q = freeSearchQuery.trim();
    const groupNames = orderedGroupNames()
      .map(g => ({ g, ids: freeGroups[g].filter(id => { const ex = plan.exercises.find(e => e.id === id); return ex && matchesFreeSearch(ex); }) }))
      .filter(({ ids }) => ids.length);
    if (!groupNames.length){
      container.innerHTML = `<div class="history-empty">${q ? 'Keine Übungen gefunden.' : 'Noch keine Übungen im Plan.'}</div>`;
      return;
    }
    container.innerHTML = '<div class="mg-list">' + groupNames.map(({ g, ids }) => {
      const isOpen = q ? true : freeGroupOpen.has(g);
      const selCount = ids.filter(id => freeSelected.has(id)).length;
      const itemsHTML = ids.map(id => {
        const ex = plan.exercises.find(e => e.id === id);
        if (!ex) return '';
        const img = ex.imageData;
        const muscleLabel = ex.mainMuscle || ex.muscleGroup || '';
        return `
          <div class="free-row ${freeSelected.has(id) ? 'checked' : ''}" data-id="${id}" data-group="${g}">
            <div class="free-row-check">✓</div>
            <div class="free-row-media">
              ${img ? `<img class="free-row-thumb" src="${img}" alt="">` : `<span class="free-row-thumb-fallback">${initials(ex.name)}</span>`}
            </div>
            <div class="free-row-mid">
              <div class="free-row-name">${exerciseNameHTML(ex.name)}</div>
              <div class="free-row-muscle">${muscleLabel}</div>
            </div>
          </div>
        `;
      }).join('');
      return `
        <div class="muscle-group">
          <button class="muscle-group-header" data-group="${g}" type="button">
            <span class="mg-name">${g}</span>
            <span class="mg-meta">${selCount ? selCount + '/' : ''}${ids.length} Übung${ids.length === 1 ? '' : 'en'} <span class="mg-arrow">${isOpen ? '▾' : '▸'}</span></span>
          </button>
          <div class="muscle-group-body" style="display:${isOpen ? 'block' : 'none'}">
            ${itemsHTML}
          </div>
        </div>
      `;
    }).join('') + '</div>';

    wireMuscleGroupReorder('#freeRows', {
      openSet: freeGroupOpen,
      rerender: renderRows,
      commitOrder: (newVisibleOrder) => {
        freeGroupOrder = [...newVisibleOrder, ...freeGroupOrder.filter(g => !newVisibleOrder.includes(g))];
        renderRows();
      }
    });

    wireFreeRowDrag();
  }

  function wireFreeRowDrag(){
    const rowsOf = group => Array.from(document.querySelectorAll(`#freeRows .free-row[data-group="${CSS.escape(group)}"]`));

    document.querySelectorAll('#freeRows .free-row').forEach(el => {
      const group = el.dataset.group;
      const id = el.dataset.id;
      wireRowReorder(el, {
        manualScroll: false, // touch-action:pan-y, der Browser scrollt selbst
        siblings: () => rowsOf(group),
        findRow: () => rowsOf(group).find(t => t.dataset.id === id),
        onDrop: (visibleIds, from, to) => {
          moveVisibleItem(freeGroups[group], visibleIds, from, to);
          renderRows();
        },
        onTap: () => {
          if (freeSelected.has(id)) freeSelected.delete(id); else freeSelected.add(id);
          renderRows();
        }
      });
    });
  }
  renderRows();

  document.getElementById('freeSearch').oninput = (e) => {
    freeSearchQuery = e.target.value;
    renderRows();
  };
  document.getElementById('btnBack').onclick = () => history.back();
  document.getElementById('btnGo').onclick = () => {
    const orderedIds = orderedGroupNames().flatMap(g => freeGroups[g]);
    const list = orderedIds.filter(id => freeSelected.has(id)).map(id => plan.exercises.find(e => e.id === id));
    if (!list.length){ appNotice('Bitte mindestens eine Übung auswählen'); return; }
    startSession(list, null, 'frei');
  };
}

