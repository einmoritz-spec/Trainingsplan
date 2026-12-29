# Server „essensfoto“

Cloudflare Worker für Mahlzeiten per Foto (`/analyze`) und per Text (`/text`). Aufbau und Schutz stehen oben in `index.mjs`, Tests in `tests/food-photo-worker.test.js`.

- **Kein API-Key:** Der Aufruf läuft über die AI-Bindung und das aufgeladene Guthaben (AI Gateway, Unified Billing). In diesem Ordner darf nie ein Schlüssel oder Kopplungscode stehen.
- **Bindungen:** `AI` (Workers AI), `DB` (D1-Datenbank `essensfoto`, Tabellen in `schema.sql`).
- **Gateway `essensfoto` (Soll):** Protokoll aus, Zero Data Retention an, Ausgabenlimit 5 $ je 30 Tage. Automatisches Aufladen bleibt aus.
- **Veröffentlichen:** Als Worker `essensfoto` hochladen, aber nur mit dem Standard-Export. Die übrigen Exporte in `index.mjs` sind für die Tests, Cloudflare nimmt als benannte Exporte nur Handler an. Also eine Datei mit `export { default } from './index.mjs'` bündeln (z. B. mit esbuild) und das Ergebnis hochladen. Ein Merge auf GitHub ändert nur die App, nicht den Server.

- **Erst Server, dann App:** Neue Funktionen zuerst hier veröffentlichen, dann die App mergen.

## Neuer Kopplungscode

Einen zufälligen Code erzeugen (mindestens 10 Zeichen, nur A–Z und 0–9) und nur seinen SHA-256-Wert mit Ablaufzeit eintragen:

```sql
INSERT INTO pair_codes (hash, expires) VALUES ('<sha256 des Codes>', <Ablauf in Millisekunden seit 1970>);
```

Höchstens drei Geräte gleichzeitig. Handy verloren: Zeile in `devices` löschen, dann ist es sofort gesperrt.
