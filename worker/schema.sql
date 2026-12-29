-- Nur gekoppelte Geräte und Verbrauch. Fotos, Hinweise und Ergebnisse werden nie gespeichert.
CREATE TABLE IF NOT EXISTS pair_codes (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, jwk TEXT NOT NULL, created INTEGER NOT NULL);
-- cost in Millionstel US-Dollar. state: open (reserviert), done (abgerechnet), failed (keine Kosten)
CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, day TEXT NOT NULL, month TEXT NOT NULL, cost INTEGER NOT NULL, state TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS requests_month ON requests (month);
