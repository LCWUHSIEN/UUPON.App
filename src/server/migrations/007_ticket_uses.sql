-- 門市核銷紀錄：每張票券最多一筆，與票券狀態變更在同一個交易內寫入。
CREATE TABLE ticket_uses (
  id TEXT PRIMARY KEY NOT NULL,
  ticket_id TEXT NOT NULL UNIQUE REFERENCES tickets(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  at TEXT NOT NULL
);
