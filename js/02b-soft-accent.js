/* ---------------------------------------------------
   Akzentfarbe im Stil „Weich"
   ---------------------------------------------------
   css/soft.css ist auf Orange abgestimmt: Taste, Flüssigkeit, Schrift, Diagramme und getönte
   Etiketten sind eigene Abstufungen davon. Bei einer anderen Farbe werden genau diese
   Abstufungen hier neu berechnet und als CSS-Variablen auf <html> gesetzt. Material, Licht
   und Schatten bleiben unverändert. Beim Standard-Orange wird nichts gesetzt, dann gelten
   die Werte aus css/soft.css.

   Gerechnet wird in OKLCH (Helligkeit, Buntheit, Farbton), weil gleiche Helligkeit dort auch
   gleich hell aussieht — so sitzt Blau genauso im Material wie Orange.

   Die Wahl ist eigenständig (plan.softAccentColorId/softAccentCustomHex) und lässt die
   Akzentfarbe des Stils „Klassisch" (plan.accentColorId/accentCustomHex) unberührt.
--------------------------------------------------- */
const SOFT_ACCENT_DEFAULT = { id: 'soft-orange', name: 'Orange (Standard)', hex: '#EE5A1F' }; // = --accent in css/soft.css

function hexToOklch(hex){
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}
// Farben außerhalb des darstellbaren Bereichs verlieren Buntheit, nicht Helligkeit.
function oklchToHex(L, C, h){
  for (let c = Math.max(0, C); ; c -= 0.004){
    const A = Math.max(0, c) * Math.cos(h), B = Math.max(0, c) * Math.sin(h);
    const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
    const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
    const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
    if (c > 0 && rgb.some(v => v < -0.0005 || v > 1.0005)) continue;
    return '#' + rgb.map(v => {
      const x = Math.min(1, Math.max(0, v));
      const n = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
      return Math.round(n * 255).toString(16).padStart(2, '0');
    }).join('');
  }
}

// Alle Abstufungen zu einer Farbe. Sehr helle und sehr dunkle Töne werden so weit angepasst,
// dass sie sich vom Grund abheben (Beige auf Salbeigrau wäre sonst unsichtbar).
function softAccentTones(hex, mode){
  const dark = mode === 'dark';
  const base = hexToOklch(hex);
  let L = Math.min(dark ? 0.82 : 0.77, Math.max(dark ? 0.58 : 0.48, base.l));
  const k = Math.min(1.15, base.c / 0.194); // Buntheit im Verhältnis zum Standard-Orange
  // Reines Gelb kippt beim Abdunkeln ins Olive; auf hellem Grund deshalb etwas wärmer
  const deg = base.h * 180 / Math.PI;
  const hue = base.h - (dark ? 0 : 8 * Math.max(0, 1 - Math.abs(deg - 104) / 16)) * Math.PI / 180;
  const tone = (l, c) => oklchToHex(l, c * k, hue);
  const triplet = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  const contrast = (a, b) => {
    const la = hexLuminance(a), lb = hexLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  // Leuchtende Töne (Neongrün) wirken heller, als ihr L sagt: abdunkeln, bis sie sich abheben
  while (!dark && L > 0.5 && contrast(tone(L, 0.194), '#DEE2DE') < 1.6) L -= 0.01;
  const accent = tone(L, 0.194);

  // Schrift: 4,6:1 gegen die ungünstigste Fläche (hell: Mulde, dunkel: Karte)
  let inkL = dark ? Math.max(L, 0.74) : Math.min(L, 0.52);
  let ink = tone(inkL, 0.165);
  while (contrast(ink, dark ? '#292B30' : '#D3D8D3') < 4.6 && inkL > 0.1 && inkL < 0.98){
    inkL += dark ? 0.01 : -0.01;
    ink = tone(inkL, 0.165);
  }

  const top = tone(L + 0.03, 0.185), bottom = tone(L - 0.048, 0.195);
  // Zeichen auf der farbigen Taste: weiß, solange es sich abhebt, sonst dunkel
  const onHot = contrast(accent, '#ffffff') >= 2.9 ? '#ffffff' : '#1B211E';
  const g1 = Math.min(L, 0.72) - 0.019;
  return {
    '--accent': accent, '--accent-ink': ink, '--record': ink, '--accent-3': tone(L - 0.019, 0.195),
    '--accent-contrast': onHot, '--on-hot': onHot,
    '--protein': tone(g1, 0.195), '--carbs': tone(g1 + (0.87 - g1) * 0.62, 0.139),
    '--mg-1': tone(g1, 0.195), '--mg-2': tone(g1 + (0.87 - g1) * 0.49, 0.159), '--mg-3': tone(g1 + (0.87 - g1) * 0.87, 0.096),
    '--hot-1': top, '--hot-2': bottom,
    '--hot-deep': triplet(tone(0.38, 0.127)), '--hot-glint': triplet(tone(0.85, 0.092)),
    '--liq-1': tone(Math.min(0.88, L + 0.11), 0.15), '--liq-2': tone(L + 0.018, 0.188), '--liq-3': tone(L - 0.044, 0.194),
    '--surf': tone(Math.min(0.92, L + 0.176), 0.102),
    '--calm-1': dark ? tone(0.489, 0.099) : tone(0.848, 0.072), '--calm-2': dark ? tone(0.405, 0.083) : tone(0.78, 0.099),
    '--tint-hot': `rgba(${triplet(dark ? tone(L + 0.05, 0.17) : accent)},${dark ? 0.16 : 0.14})`,
    '--thumb-1': dark ? tone(0.35, 0.06) : tone(0.912, 0.035), '--thumb-2': dark ? tone(0.299, 0.044) : tone(0.872, 0.046),
    '--note-accent': tone(0.781, 0.136)
  };
}

// Setzt bzw. entfernt die Abstufungen auf <html>. hex === null: zurück zu css/soft.css.
function applySoftAccent(hex, mode){
  const root = document.documentElement.style;
  const isDefault = !hex || hex.toLowerCase() === SOFT_ACCENT_DEFAULT.hex.toLowerCase();
  Object.entries(softAccentTones(hex || SOFT_ACCENT_DEFAULT.hex, mode)).forEach(([name, value]) => {
    if (isDefault) root.removeProperty(name);
    else root.setProperty(name, value);
  });
}

// So sieht eine Farbe der Palette im Stil „Weich" tatsächlich aus (für die Farbfelder).
function accentDisplayHex(hex){
  if (!isSoftStyle() || hex === SOFT_ACCENT_DEFAULT.hex) return hex;
  return softAccentTones(hex, currentThemeMode())['--accent'];
}
