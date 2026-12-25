/* ---------------------------------------------------
   DIALOGE IM APP-DESIGN (statt confirm()/alert()/prompt() des Browsers)
   ---------------------------------------------------
   appConfirm(titel, { text, ok, cancel, danger }) → Promise<boolean>
   appNotice(titel, text)                          → Promise (löst auf, sobald geschlossen)
   appPrompt(titel, { value, ok })                 → Promise<string|null>

   Optik: dieselbe .centered-overlay-Hülle wie alle übrigen Popups, dadurch automatisch passend
   zu „Klassisch" (styles.css) und „Weich" (soft.css), hell und dunkel.

   Zurück-Taste: Der Dialog legt einen eigenen History-Eintrag an und wird IMMER über popstate
   beendet, egal ob per Knopf (history.back()) oder Hardware-Zurück. Er benutzt bewusst nicht
   overlayCloseStack: Er liegt oft über einem schon offenen Popup, und dessen Eintrag würde sonst
   beim Schließen des Dialogs mit abgeräumt. Weil das Promise erst nach dem popstate auflöst,
   darf der Aufrufer danach gefahrlos selbst navigieren oder sein Popup schließen.
--------------------------------------------------- */
let appDialogOnPop = null;       // vom popstate-Handler (06-navigation.js) zuerst geprüft
let appDialogChain = Promise.resolve();
const appDialogPending = new Set();

function appConfirm(title, opts){
  return openAppDialog({ cancel: 'Abbrechen', ok: 'OK', danger: true, ...opts, title }, false);
}
function appNotice(title, text){
  return openAppDialog({ ok: 'OK', title, text }, undefined);
}
function appPrompt(title, opts){
  return openAppDialog({ cancel: 'Abbrechen', ok: 'Speichern', value: '', ...opts, title, input: true }, null);
}

// Mehrere Dialoge erscheinen nacheinander. Derselbe Dialog noch einmal (z. B. Doppeltipp auf
// „Löschen") wird sofort wie „abgebrochen" beantwortet, damit nichts zweimal ausgeführt wird.
function openAppDialog(opts, dismissed){
  const key = opts.title + '\n' + (opts.text || '');
  if (appDialogPending.has(key)) return Promise.resolve(dismissed);
  appDialogPending.add(key);
  const result = appDialogChain.then(() => showAppDialog(opts, dismissed)).finally(() => appDialogPending.delete(key));
  appDialogChain = result.catch(() => {});
  return result;
}

async function showAppDialog({ title, text, ok, cancel, danger, input, value }, dismissed){
  // Schließt der Aufrufer gerade selbst ein Popup, erst dessen history.back() abwarten, sonst
  // träfe es den neuen Eintrag dieses Dialogs.
  const start = Date.now();
  do { await new Promise(r => setTimeout(r, 0)); } while (overlaySelfClosingCount > 0 && Date.now() - start < 500);

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay app-dialog';
  overlay.innerHTML = `
    <div class="add-exercise-modal" role="alertdialog" aria-modal="true" aria-labelledby="appDialogTitle" aria-describedby="appDialogText" tabindex="-1">
      <div class="app-dialog-body">
        <div class="add-exercise-modal-title" id="appDialogTitle"></div>
        <div class="app-dialog-text" id="appDialogText"></div>
        ${input ? '<input type="text" class="app-dialog-input" enterkeyhint="done" autocomplete="off" aria-labelledby="appDialogTitle">' : ''}
      </div>
      <div class="pop-actions">
        ${cancel ? '<button class="btn btn-ghost" type="button" data-dialog="cancel"></button>' : ''}
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-dialog="ok"></button>
      </div>
    </div>
  `;
  const $ = (sel) => overlay.querySelector(sel);
  $('#appDialogTitle').textContent = title;
  if (text) $('#appDialogText').textContent = text; else $('#appDialogText').remove();
  const okBtn = $('[data-dialog="ok"]'), cancelBtn = $('[data-dialog="cancel"]'), field = $('input');
  okBtn.textContent = ok;
  if (cancelBtn) cancelBtn.textContent = cancel;
  if (field) field.value = value;

  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  document.body.appendChild(overlay);
  history.pushState({ view: '__overlay__', params: {} }, '', '');
  if (field){ field.focus(); field.select(); } else $('.add-exercise-modal').focus({ preventScroll: true });

  return new Promise(resolve => {
    let result = dismissed, closing = false;
    const onKey = (ev) => {
      if (ev.key === 'Escape'){ ev.preventDefault(); close(dismissed); }
      else if (ev.key === 'Enter' && ev.target === field){ ev.preventDefault(); okBtn.click(); }
    };
    const close = (r) => {
      if (closing) return;
      closing = true;
      result = r;
      overlay.style.display = 'none';
      history.back();
    };
    appDialogOnPop = () => {
      appDialogOnPop = null;
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(result);
    };
    document.addEventListener('keydown', onKey);

    // Nach langem Drücken liegt der Finger beim Öffnen noch auf dem Bildschirm. Der Klick beim
    // Loslassen darf den Dialog nicht gleich beantworten: Es zählt nur, was hier auch begann.
    let pressedOn = null;
    overlay.addEventListener('pointerdown', (ev) => { pressedOn = ev.target; });
    overlay.addEventListener('click', (ev) => {
      if (ev.detail > 0 && !pressedOn) return;
      if (ev.target === okBtn) close(field ? field.value : (cancel ? true : undefined));
      else if (ev.target === cancelBtn || (ev.target === overlay && pressedOn === overlay)) close(dismissed);
    });
  });
}
