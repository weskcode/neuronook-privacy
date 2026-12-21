-- Email list subscribers for neuronook.app.
-- Kept in its own D1 database (EMAIL_DB), separate from the cookieless visit counter.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT NOT NULL PRIMARY KEY,
  android INTEGER NOT NULL DEFAULT 0 CHECK (android IN (0, 1)),
  ios INTEGER NOT NULL DEFAULT 0 CHECK (ios IN (0, 1)),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'unsubscribed')),
  pending_android INTEGER NOT NULL DEFAULT 0 CHECK (pending_android IN (0, 1)),
  pending_ios INTEGER NOT NULL DEFAULT 0 CHECK (pending_ios IN (0, 1)),
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  updated_at TEXT NOT NULL,
  last_sent_at TEXT,
  unsubscribed_at TEXT
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_subscribers_status ON subscribers (status);

-- Ephemeral daily send counters (global and daily-salted HMAC IP hash; no raw IP stored).
-- Prior days are deleted automatically on new signups.
CREATE TABLE IF NOT EXISTS rate_limits (
  day TEXT NOT NULL,
  bucket TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, bucket)
) WITHOUT ROWID;
