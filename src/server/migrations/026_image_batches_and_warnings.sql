-- 自動檢查發現的問題，或沒有完成檢查的提示；合格時是 NULL
ALTER TABLE campaign_image_choices ADD COLUMN warning TEXT;

-- 還沒建立草稿就產生的候選圖片。建立草稿時移到活動；超過一天沒有使用就刪除。
CREATE TABLE image_batches (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  generated_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE image_batch_choices (
  batch_id TEXT NOT NULL REFERENCES image_batches(id) ON DELETE CASCADE,
  image_id TEXT PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  warning TEXT
);
