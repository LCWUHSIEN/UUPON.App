-- 每日簽到改成平台固定任務，不隸屬任何活動（ADR 0026）。每位會員一個展示日期最多一筆。
CREATE TABLE daily_check_ins (
  member_id TEXT NOT NULL REFERENCES members(id),
  date TEXT NOT NULL CHECK (date(date, '+0 days') IS NOT NULL AND date(date, '+0 days') = date),
  at TEXT NOT NULL,
  PRIMARY KEY (member_id, date)
);
INSERT INTO daily_check_ins (member_id, date, at) SELECT member_id, date, MIN(at) FROM check_ins GROUP BY member_id, date;
DROP TABLE check_ins;

-- 用舊的「每日簽到」模板建立的活動不能再參加：已發布的下架，還沒發布的取消。已發出的點數不變。
INSERT INTO campaign_log (campaign_id, at, actor, action, detail)
  SELECT id, strftime('%Y-%m-%dT%H:%M:%S', 'now', '+8 hours'), '系統', CASE status WHEN 'published' THEN 'take-down' ELSE 'cancel' END, '每日簽到改為平台固定任務'
  FROM campaigns WHERE template_id = 'check-in' AND status IN ('draft', 'pending', 'published');
UPDATE campaigns SET status = CASE status WHEN 'published' THEN 'taken-down' ELSE 'cancelled' END
  WHERE template_id = 'check-in' AND status IN ('draft', 'pending', 'published');
