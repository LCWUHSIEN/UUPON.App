-- 好友贈券（ADR 0018）：票券記錄目前的持有人與核銷用的票券編號，並保存每次贈送。
ALTER TABLE tickets ADD COLUMN holder_id TEXT REFERENCES members(id);
ALTER TABLE tickets ADD COLUMN code TEXT;
UPDATE tickets SET code = id, holder_id = (SELECT r.member_id FROM redemptions r WHERE r.id = tickets.redemption_id);
CREATE UNIQUE INDEX tickets_code ON tickets (code);
CREATE INDEX tickets_holder ON tickets (holder_id);

-- expires_at 是展示時間；created_at 與 closed_at（領取或收回）是實際時間。
-- 期限過了但沒有人處理時仍是 pending，是否過期由 expires_at 判斷；同一張票券再次贈送時才改成 expired。
CREATE TABLE ticket_gifts (
  id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  from_member_id TEXT NOT NULL REFERENCES members(id),
  to_member_id TEXT REFERENCES members(id),
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'cancelled', 'expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  closed_at TEXT,
  CHECK ((status = 'claimed') = (to_member_id IS NOT NULL)),
  CHECK (to_member_id IS NULL OR to_member_id <> from_member_id)
);

-- 每張票券同時只能有一個等待領取的贈送，而且只能送出一次
CREATE UNIQUE INDEX ticket_gifts_open ON ticket_gifts (ticket_id) WHERE status IN ('pending', 'claimed');
CREATE INDEX ticket_gifts_sender ON ticket_gifts (from_member_id, status);

-- 第二位示範會員，用來示範領取
INSERT OR IGNORE INTO members (id) VALUES ('demo-friend');
