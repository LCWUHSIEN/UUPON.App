-- 從文件產生的活動（ADR 0028）：同一次產生的活動有相同的 plan_id；只保存檔名與每個欄位的依據，不保存檔案
CREATE TABLE campaign_sources (
  campaign_id TEXT PRIMARY KEY NOT NULL REFERENCES campaigns(id),
  plan_id TEXT NOT NULL,
  files TEXT NOT NULL,
  fields TEXT NOT NULL
);
