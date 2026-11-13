-- One row per player per solved daily puzzle.
CREATE TABLE IF NOT EXISTS scores (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  puzzle     INTEGER NOT NULL,          -- puzzle number (1 = launch day)
  player_id  TEXT    NOT NULL,          -- random ID stored in the player's browser
  name       TEXT    NOT NULL,          -- public nickname
  strips     INTEGER NOT NULL,          -- strips used (lower is better)
  hints      INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,          -- ms since epoch
  UNIQUE (puzzle, player_id)
);

CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (puzzle, strips, hints, created_at);
