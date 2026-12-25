-- A visitor describes a model. The owner approves it, then the runner builds it.
CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'running', 'done', 'failed', 'rejected')),
  step TEXT NOT NULL DEFAULT '',        -- what the runner is doing now
  message TEXT NOT NULL DEFAULT '',     -- why it was rejected or failed
  brief TEXT NOT NULL DEFAULT '',       -- the prompt written for the Visualize skill
  cost_usd REAL,                        -- the agent's own estimate, all attempts together
  attempt INTEGER NOT NULL DEFAULT 0,   -- an old runner cannot write over a newer attempt
  seen_at INTEGER,                      -- last sign of life from the runner
  submission_id INTEGER REFERENCES submissions(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX requests_status ON requests(status, id);
CREATE INDEX requests_user ON requests(user_id, id);
