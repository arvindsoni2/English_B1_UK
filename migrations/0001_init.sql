-- Past mock results. `data` holds the full JSON summary shown on the progress table.
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  mock INTEGER NOT NULL,
  overall INTEGER,
  verdict TEXT,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_at ON attempts(at DESC);
