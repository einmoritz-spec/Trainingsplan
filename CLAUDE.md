# Trainingsplan

- Nach jeder Änderung an App-Dateien (HTML, CSS, JS, Bilder) und nach jedem Merge
  `node tools/offline-liste.js` ausführen und `sw.js` mit committen. Die App startet aus dem
  gespeicherten Stand; ohne diesen Schritt kommt die Änderung auf dem Handy nicht an.
  `CACHE_NAME` nicht mehr von Hand hochzählen. Bei Merge-Konflikten im Prüfsummen-Block eine
  Seite nehmen und den Befehl erneut ausführen.
- Neue Dateien in `APP_SHELL` in `sw.js` eintragen.
- Tests: `npm test`
