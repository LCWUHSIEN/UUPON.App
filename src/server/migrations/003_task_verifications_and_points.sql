CREATE TABLE members (
  id TEXT PRIMARY KEY NOT NULL
);

INSERT INTO members (id) VALUES ('demo-member');

CREATE TABLE survey_responses (
  id TEXT PRIMARY KEY NOT NULL,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  questions TEXT NOT NULL,
  answers TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE INDEX survey_responses_campaign ON survey_responses (campaign_id, at, id);

CREATE TABLE task_verifications (
  id INTEGER PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  template_id TEXT,
  result TEXT NOT NULL CHECK (result IN ('passed', 'rejected')),
  reason TEXT,
  response_id TEXT UNIQUE REFERENCES survey_responses(id),
  display_time TEXT NOT NULL,
  at TEXT NOT NULL,
  CHECK ((result = 'passed' AND reason IS NULL)
      OR (result = 'rejected' AND reason IS NOT NULL AND response_id IS NULL))
);

CREATE INDEX task_verifications_campaign ON task_verifications (campaign_id, id);

CREATE TABLE point_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  campaign_id TEXT REFERENCES campaigns(id),
  verification_id INTEGER UNIQUE REFERENCES task_verifications(id),
  source_kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  delta INTEGER NOT NULL CHECK (typeof(delta) = 'integer' AND delta <> 0),
  at TEXT NOT NULL,
  UNIQUE (source_kind, source_id),
  CHECK (source_kind <> 'task-grant' OR (campaign_id IS NOT NULL AND delta > 0))
);

CREATE UNIQUE INDEX point_transactions_one_task_grant
  ON point_transactions (member_id, campaign_id) WHERE source_kind = 'task-grant';

CREATE INDEX point_transactions_campaign_grants
  ON point_transactions (campaign_id, member_id) WHERE source_kind = 'task-grant';

CREATE INDEX point_transactions_member ON point_transactions (member_id, at DESC, id DESC);
