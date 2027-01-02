/* Trägt in sw.js zu jeder Datei der App ihre Prüfsumme und den Cache-Namen ein.

   Aufruf nach JEDER Änderung an App-Dateien: node tools/offline-liste.js
   Die App startet aus dem gespeicherten Stand. Nur wenn sich sw.js ändert, holt das Handy die
   neuen Dateien — ohne diesen Schritt kommt eine Änderung dort also nicht an.
   tests/offline-liste.test.js schlägt fehl, wenn die Liste nicht mehr stimmt. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const BLOCK = /\/\/ <Prüfsummen>[\s\S]*?\/\/ <\/Prüfsummen>/;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

function shellFiles(sw){
  const list = sw.match(/const APP_SHELL = \[([\s\S]*?)\n\];/)[1].replace(/^\s*\/\/.*$/gm, '');
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function buildBlock(sw){
  const lines = shellFiles(sw).map((url) => {
    const data = fs.readFileSync(path.join(ROOT, url === './' ? 'index.html' : url));
    return `  '${url}': '${crypto.createHash('sha256').update(data).digest('hex')}',`;
  });
  const version = crypto.createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12);
  return [
    '// <Prüfsummen> erzeugt von tools/offline-liste.js, nicht von Hand ändern',
    `const BUILD_STAMP = '${read('js/04-utils.js').match(/const BUILD_STAMP = '([^']*)'/)[1]}';`,
    `const CACHE_NAME = 'trainingsplan-cache-${version}';`,
    'const FILE_HASHES = {', ...lines, '};',
    '// </Prüfsummen>'
  ].join('\n');
}

module.exports = { BLOCK, read, buildBlock };

if (require.main === module){
  const sw = read('sw.js');
  if (sw.match(BLOCK)[0] === buildBlock(sw)) console.log('Offline-Liste war schon aktuell.');
  else {
    // Erst den Stempel „Version vom …" (Einstellungen) setzen, er zählt zur Prüfsumme
    const stamp = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    const utils = read('js/04-utils.js').replace(/const BUILD_STAMP = '[^']*';/, `const BUILD_STAMP = '${stamp}';`);
    fs.writeFileSync(path.join(ROOT, 'js/04-utils.js'), utils);
    fs.writeFileSync(path.join(ROOT, 'sw.js'), sw.replace(BLOCK, () => buildBlock(sw)));
    console.log(`Offline-Liste aktualisiert, Version vom ${stamp}.`);
  }
}
