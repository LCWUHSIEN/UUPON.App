-- 會員端的 App 內通知（ADR 0020）：通知由目前的資料算出，這裡只記錄哪些已讀。
CREATE TABLE notification_reads (
  member_id TEXT NOT NULL REFERENCES members(id),
  key TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (member_id, key)
);
