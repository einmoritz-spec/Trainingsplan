// Hinweis „Auf den Startbildschirm legen“ (nur auf Handy und Tablet, nur im Browser).
// Ist die App schon installiert, erscheint er nicht: Die installierte App setzt beim Start
// einen Merker (Android teilt den Speicher mit dem Browser), außerdem fragt der Browser,
// wo er es kann, selbst nach (getInstalledRelatedApps). Einmal weggetippt, kommt er nie wieder.
// Einstellungen über Attribute am <script>-Tag:
//   data-schluessel  Name für den Merker (je App eigener)
//   data-symbol      App-Symbol (Bilddatei)
//   data-ueber       Leiste, über der der Hinweis schweben soll (z. B. ".bottom-nav")
//   data-hg, data-text, data-grau, data-akzent, data-rand   Farben (auch var(--…))
(function () {
  const s = document.currentScript;
  const d = (k, v) => (s && s.dataset[k]) || v;
  const KEY = 'installhinweis-' + d('schluessel', 'app');
  const ua = navigator.userAgent;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const samsung = /SamsungBrowser/.test(ua);
  const touch = matchMedia('(pointer: coarse)').matches;
  let gemerkt = false;
  try { gemerkt = localStorage.getItem(KEY) === 'aus'; } catch (e) {}
  // in der installierten App: merken, dass sie installiert ist
  if (standalone()) { merken(); return; }
  if (gemerkt || !touch) return;
  let installiert = false;
  const pruefung = (navigator.getInstalledRelatedApps ? navigator.getInstalledRelatedApps() : Promise.resolve([]))
    .then((a) => { if (a && a.length) { installiert = true; merken(); } })
    .catch(() => {});

  let angebot = null;
  let el = null;
  const start = Date.now();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    angebot = e;
    setTimeout(() => zeigen('direkt'), Math.max(0, 2500 - (Date.now() - start)));
  });
  window.addEventListener('appinstalled', () => { merken(); weg(); });

  // Browser ohne eigenes Angebot: kurze Anleitung
  if (ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)) setTimeout(() => zeigen('ios'), 4000);
  else if (samsung) setTimeout(() => { if (!angebot) zeigen('samsung'); }, 6000);

  function merken() { try { localStorage.setItem(KEY, 'aus'); } catch (e) {} }
  function weg() {
    if (!el) return;
    el.classList.remove('ih-an');
    setTimeout(() => { el && el.remove(); el = null; }, 250);
  }

  const TEILEN = '<svg viewBox="0 0 24 24"><path d="M12 15V3.5m0 0L7.5 8M12 3.5 16.5 8M7 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H17"/></svg>';
  const MENUE = '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';

  async function zeigen(art) {
    await pruefung;
    if (el || installiert || standalone()) return;
    try { if (localStorage.getItem(KEY) === 'aus') return; } catch (e) {}
    if (art === 'direkt' && !angebot) return;
    stil();
    el = document.createElement('div');
    el.className = 'ih';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Auf den Startbildschirm legen');
    const zeile = art === 'ios'
      ? `<span class="ih-weg">${TEILEN} → „Zum Home-Bildschirm“</span>`
      : art === 'samsung'
        ? `<span class="ih-weg">${MENUE} → „Seite hinzufügen zu“ → „Startbildschirm“</span>`
        : '';
    el.innerHTML = `
      <img class="ih-symbol" src="${d('symbol', '')}" alt="">
      <button class="ih-los" type="button"><b>Auf den Startbildschirm legen</b>${zeile}</button>
      <button class="ih-zu" type="button" aria-label="Nicht mehr anzeigen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    const leiste = d('ueber', '') && document.querySelector(d('ueber', ''));
    const h = leiste && leiste.offsetParent ? leiste.getBoundingClientRect().height : 0;
    el.style.bottom = `calc(${Math.round(h)}px + 12px + ${h ? '0px' : 'env(safe-area-inset-bottom, 0px)'})`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el && el.classList.add('ih-an')));
    el.querySelector('.ih-zu').onclick = () => { merken(); weg(); };
    el.querySelector('.ih-los').onclick = async () => {
      if (!angebot) return; // Anleitung: der Weg steht im Hinweis
      const a = angebot;
      angebot = null;
      weg();
      a.prompt();
      try { if ((await a.userChoice).outcome === 'accepted') merken(); } catch (e) {}
    };
  }

  function stil() {
    if (document.getElementById('ih-stil')) return;
    const st = document.createElement('style');
    st.id = 'ih-stil';
    st.textContent = `
.ih{position:fixed;left:12px;right:12px;margin:0 auto;max-width:420px;z-index:45;display:flex;align-items:center;gap:12px;
  padding:10px 4px 10px 12px;border-radius:16px;background:${d('hg', '#fff')};color:${d('text', '#111')};
  border:1px solid ${d('rand', 'rgba(0,0,0,.1)')};box-shadow:0 10px 30px -10px rgba(0,0,0,.35);
  transform:translateY(16px);opacity:0;transition:transform .25s ease,opacity .25s ease;font:inherit;-webkit-tap-highlight-color:transparent}
.ih.ih-an{transform:none;opacity:1}
.ih-symbol{width:38px;height:38px;border-radius:9px;flex:none;object-fit:cover;box-shadow:0 0 0 1px rgba(0,0,0,.08)}
.ih-los{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px;background:none;border:0;padding:6px 0;margin:0;
  color:inherit;font:inherit;text-align:left;cursor:pointer}
.ih-los b{font-weight:650;font-size:15.5px;color:${d('akzent', '#1a73e8')}}
.ih-weg{display:block;font-size:13px;line-height:1.4;color:${d('grau', '#666')}}
.ih-weg svg{display:inline-block;vertical-align:-4px;width:17px;height:17px;fill:none;stroke:${d('akzent', '#1a73e8')};stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ih-zu{flex:none;width:44px;height:44px;display:grid;place-items:center;background:none;border:0;border-radius:12px;color:${d('grau', '#666')};cursor:pointer}
.ih-zu svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
@media (prefers-reduced-motion:reduce){.ih{transition:none}}`;
    document.head.appendChild(st);
  }
})();
