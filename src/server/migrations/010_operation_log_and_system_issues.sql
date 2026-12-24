-- 操作紀錄：品牌資料、圖片與共用設定的變更。活動的操作仍寫在 campaign_log，查閱時合併列出。
CREATE TABLE operation_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);

-- 系統問題：AI 失敗與伺服器錯誤，供工程人員排查。
CREATE TABLE system_issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  source TEXT NOT NULL,
  reason TEXT NOT NULL,
  provider TEXT,
  detail TEXT NOT NULL DEFAULT ''
);
