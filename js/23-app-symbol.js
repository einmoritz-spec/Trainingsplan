/* ---------------------------------------------------
   App-Symbol passend zu Stil und Akzentfarbe
   ---------------------------------------------------
   Stil „Weich": Salbeigrau (hell) bzw. Anthrazit (dunkel), Schleife in der dort
   gewählten Akzentfarbe (Standard Orange: weich-hell/weich-dunkel, sonst weich-hell-blue usw.).
   Stil „Klassisch": Schleife in der Akzentfarbe; bei Gelb (Standard) bleibt das goldene Original.

   Eine Web-App kann ihr Symbol auf dem Startbildschirm nicht selbst austauschen. Android/Chrome
   liest beim Start die manifest.json und übernimmt ein geändertes Symbol von sich aus, meist
   nach Rückfrage. Deshalb merkt sich die Seite die Wahl unter 'appSymbol' in IndexedDB, und
   sw.js setzt beim Ausliefern der manifest.json die passenden Bilder ein. Die Adresse der
   manifest.json bleibt dabei gleich, sonst würde die Installation sie nicht wiedererkennen.
   iOS übernimmt das Symbol nur beim Hinzufügen zum Home-Bildschirm (apple-touch-icon).

   Bilder: assets/icons/symbole/, erzeugt mit tools/app-symbole.py.
--------------------------------------------------- */

// Eigene Farben (Farbwähler, Favoriten) bekommen das Symbol der ähnlichsten Farbe der Palette.
// Verglichen wird vor allem der Farbton; fast farblose Töne behalten das Original.
function nearestSymbolId(hex, palette){
  const hsl = (h) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return { h: 0, s: 0, l };
    const hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: hue * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
  };
  const a = hsl(hex);
  if (a.s < 0.12) return 'yellow';
  let best = 'yellow', bestDist = Infinity;
  palette.forEach(c => {
    const b = hsl(c.hex);
    const dh = Math.abs(a.h - b.h);
    const dist = Math.min(dh, 360 - dh) / 30 + Math.abs(a.l - b.l) * 1.5 + Math.abs(a.s - b.s) * 0.5;
    if (dist < bestDist){ bestDist = dist; best = c.id; }
  });
  return best;
}

// Beim Farbmodus „Auto" gilt im Stil „Weich" immer das helle Symbol — sonst würde Android
// morgens und abends nach einer Aktualisierung fragen.
function currentAppSymbolId(){
  const c = currentAccentColor();
  const id = ACCENT_COLORS.some(a => a.id === c.id) ? c.id : nearestSymbolId(c.hex, ACCENT_COLORS);
  if (!isSoftStyle()) return id;
  const soft = currentThemeMode() === 'dark' && plan.themeMode !== 'auto' ? 'weich-dunkel' : 'weich-hell';
  // Fast farblose Töne behalten wie im Stil „Klassisch" das Original des Stils
  const colorless = id === 'yellow' && c.id !== 'yellow' && hexToOklch(c.hex).c < 0.04;
  return c.id === SOFT_ACCENT_DEFAULT.id || colorless ? soft : `${soft}-${id}`;
}

function appSymbolUrl(kind){
  const id = currentAppSymbolId();
  if (id === 'yellow') return kind === 'touch' ? 'assets/icons/apple-touch-icon.png' : 'assets/icons/icon-192.png';
  return `assets/icons/symbole/${id}-${kind === 'touch' ? 'touch-180' : '192'}.png`;
}

let savedAppSymbolId = null;
function syncAppSymbol(){
  if (!plan) return;
  const id = currentAppSymbolId();
  if (id === savedAppSymbolId) return;
  savedAppSymbolId = id;
  const touch = document.querySelector('link[rel="apple-touch-icon"]');
  if (touch) touch.setAttribute('href', appSymbolUrl('touch'));
  const fav = document.querySelector('link[rel="icon"]');
  if (fav) fav.setAttribute('href', id === 'yellow' ? 'assets/icons/favicon.png' : appSymbolUrl());
  // localStorage für den Schnipsel im <head> von index.html, IndexedDB für den Service Worker
  try{ localStorage.setItem('appSymbolId', id); }catch(e){ /* dann ohne */ }
  openIDB().then(db => db && idbSet(db, 'appSymbol', id));
}
