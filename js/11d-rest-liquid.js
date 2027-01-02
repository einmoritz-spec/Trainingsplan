/* ---------------------------------------------------
   11d-rest-liquid.js
   ---------------------------------------------------
   Pausenanzeige im Stil „Weich": Der Timer-Kasten läuft beim Start der Pause mit Flüssigkeit
   voll und leert sich bis zum Ende. Ist die Pause vorbei, schwappt er einmal ganz voll.
   „Klassisch" behält den Rahmen aus 11c-active-session-rest.js.

   Farben kommen ausschließlich aus den Akzent-Variablen (--liq-*, --on-hot), passen also zu
   jeder Akzentfarbe (siehe 02b-soft-accent.js). Die Zahl gibt es zweimal übereinander: unten in
   der Schriftfarbe, oben (.time-box-rest-lit) in der Farbe für „auf Akzent", zugeschnitten auf
   die Flüssigkeit. So wechselt sie genau an der Oberfläche die Farbe.
--------------------------------------------------- */
const REST_LIQUID_END_SEC = 1.7;
let restLiquid = null; // { rest, startedAt, endedAt, raf, lastDraw, canvas, colors, colorsAt }

function restLiquidEnabled(){ return isSoftStyle() && restRingEnabled(); }
function restLiquidStill(){ return !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
function restLiquidEnding(){ return !!(restLiquid && restLiquid.endedAt); }

// Füllhöhe 0..1 während der Pause: läuft in 0,9 s voll und sinkt dann mit der Restzeit.
function restLiquidLevel(remainingFrac, sinceStartSec){
  const pour = 1 - Math.pow(1 - Math.min(1, Math.max(0, sinceStartSec / 0.9)), 3);
  return Math.min(1, Math.max(0, remainingFrac)) * pour;
}
// Füllhöhe nach Ablauf: schnell ganz voll (etwas über den Rand), kurz halten, abfließen.
function restLiquidEndLevel(sinceEndSec){
  const t = Math.min(1, Math.max(0, sinceEndSec / REST_LIQUID_END_SEC));
  if (t < 0.35) return 1.1 * (1 - Math.pow(1 - t / 0.35, 3));
  return 1.1 * (1 - Math.pow(Math.max(0, (t - 0.4) / 0.6), 2));
}

// Beim Start der Pause und nach jedem Neu-Rendern der Trainingsseite aufgerufen. Dieselbe
// Pause läuft dabei einfach weiter, statt neu einzulaufen.
function startRestLiquid(){
  if (!restLiquidEnabled() || !restState) return;
  if (!restLiquid || restLiquid.rest !== restState){
    stopRestLiquid();
    restLiquid = { rest: restState, startedAt: performance.now(), endedAt: 0, raf: 0, lastDraw: 0, colorsAt: 0 };
  }
  cancelAnimationFrame(restLiquid.raf);
  restLiquidFrame(performance.now());
}

// Räumt die Anzeige weg (Abbruch, neues Training, Ende der Schlusswelle).
function stopRestLiquid(){
  if (!restLiquid) return;
  cancelAnimationFrame(restLiquid.raf);
  const ending = restLiquid.endedAt;
  restLiquid = null;
  const canvas = document.getElementById('restLiquid');
  if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  const lit = document.getElementById('plateRestLit');
  if (lit) lit.style.clipPath = '';
  if (ending && !restState) collapseRestBox();
}

// Startet die Schlusswelle. false = keine Welle (Klassisch, App im Hintergrund, reduzierte
// Bewegung), dann klappt endRest() den Kasten wie gewohnt sofort zu.
function finishRestLiquid(){
  const box = document.getElementById('plateEl');
  if (!restLiquid || !box || !restLiquidEnabled() || document.hidden || restLiquidStill()) return false;
  restLiquid.endedAt = performance.now();
  return true;
}

function restLiquidFrame(now){
  const s = restLiquid;
  if (!s) return;
  const canvas = document.getElementById('restLiquid');
  const box = document.getElementById('plateEl');
  // Seite verlassen, Pause von außen beendet oder Kasten während der Schlusswelle neu gebaut
  if (!canvas || !box.classList.contains('resting') || (!s.endedAt && restState !== s.rest)){ stopRestLiquid(); return; }
  if (s.endedAt && now - s.endedAt >= REST_LIQUID_END_SEC * 1000){ stopRestLiquid(); return; }
  s.raf = requestAnimationFrame(restLiquidFrame);
  // Nach dem Einlaufen reichen rund 30 Bilder pro Sekunde, das schont den Akku
  const calm = !s.endedAt && now - s.startedAt > 2000;
  if (calm && s.canvas === canvas && now - s.lastDraw < 30) return;
  s.lastDraw = now;
  s.canvas = canvas;
  drawRestLiquid(s, canvas, now);
}

function drawRestLiquid(s, canvas, now){
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph){ canvas.width = pw; canvas.height = ph; }
  if (!s.colors || now - s.colorsAt > 1000){
    s.colors = ['--liq-1', '--liq-2', '--liq-3', '--on-hot'].map(cssVar);
    s.colorsAt = now;
  }
  const [light, mid, deep, on] = s.colors;
  const still = restLiquidStill();
  const sinceStart = (now - s.startedAt) / 1000;
  const level = s.endedAt
    ? restLiquidEndLevel((now - s.endedAt) / 1000)
    : restLiquidLevel((s.rest.endTime - Date.now()) / (s.rest.duration * 1000), still ? 9 : sinceStart);
  const swell = still ? 0 : s.endedAt ? 5 : 2.4 + 7 * Math.exp(-sinceStart * 1.6);
  const t = now / 1000;
  const top = h + 2 - level * (h + 4);
  const surface = (x, phase) => top + swell * (Math.sin(x / 34 + t * 1.7 + phase) + 0.5 * Math.sin(x / 17 - t * 2.3 + phase * 2));

  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  // Heller Saum nur direkt an der Oberfläche, darunter satt, damit die Zahl lesbar bleibt
  const fill = c.createLinearGradient(0, top - swell, 0, top + Math.max(60, h - top));
  fill.addColorStop(0, light); fill.addColorStop(0.16, mid); fill.addColorStop(1, deep);
  c.fillStyle = fill;
  const wave = (phase, alpha, lift) => {
    c.globalAlpha = alpha;
    c.beginPath(); c.moveTo(0, h + 4);
    for (let x = 0; x < w + 5; x += 5) c.lineTo(x, surface(x, phase) - lift);
    c.lineTo(w + 5, h + 4); c.fill();
  };
  if (!still) wave(2.2, 0.4, 3);
  wave(0, 1, 0);
  if (!still){
    c.fillStyle = on;
    for (let i = 0; i < 7; i++){
      const rise = (t * (0.1 + i * 0.017) + i * 0.37) % 1;
      const x = w * (0.1 + i * 0.135) + 4 * Math.sin(t * 2 + i), y = h + 4 - rise * (h + 4);
      if (y < surface(x, 0) + 5) continue;
      c.globalAlpha = 0.28 * Math.sin(rise * Math.PI);
      c.beginPath(); c.arc(x, y, 1.4 + (i % 3) * 0.8, 0, 7); c.fill();
    }
  }
  c.globalAlpha = 1;

  const lit = document.getElementById('plateRestLit');
  if (!lit) return;
  let path = `M0 ${h + 4}`;
  for (let x = 0; x < w + 5; x += 5) path += `L${x} ${surface(x, 0).toFixed(1)}`;
  lit.style.clipPath = `path("${path}L${w + 5} ${h + 4}Z")`;
}
