-- 每日簽到（ADR 0025）：每位會員在每個活動，一個展示日期最多一筆。
CREATE TABLE check_ins (
  member_id TEXT NOT NULL REFERENCES members(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  date TEXT NOT NULL CHECK (date(date, '+0 days') IS NOT NULL AND date(date, '+0 days') = date),
  at TEXT NOT NULL,
  PRIMARY KEY (member_id, campaign_id, date)
);
