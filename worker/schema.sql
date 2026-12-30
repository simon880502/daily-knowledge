CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cat TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  day TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  used_date TEXT,
  used_cat TEXT
);
CREATE INDEX IF NOT EXISTS idx_status ON suggestions(status, id);
CREATE INDEX IF NOT EXISTS idx_day ON suggestions(day);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0
);
