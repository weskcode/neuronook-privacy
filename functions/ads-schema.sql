-- Ad plans for the owner's page at neuronook.app/stats?view=ads.
-- Kept in its own D1 database (ADS_DB), separate from the visit counter and the email lists.
-- `body` is large, so it comes last and the table keeps its row ids. A search for the newest version then does not read it.
-- Each save adds a version. Nothing is updated or deleted, so an earlier version can be restored.
CREATE TABLE IF NOT EXISTS ad_plans (
  channel TEXT NOT NULL CHECK (channel IN ('apple', 'meta', 'tiktok')),
  version INTEGER NOT NULL CHECK (version > 0),
  change TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (channel, version)
);
