-- 點鑽人員上傳的品牌商標、品牌活動圖與產品的商品圖。沒有上傳時是 NULL，會員端顯示示意圖。
CREATE TABLE images (
  id TEXT PRIMARY KEY NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  data BLOB NOT NULL
);

ALTER TABLE brands ADD COLUMN logo_image_id TEXT REFERENCES images(id);
ALTER TABLE brands ADD COLUMN photo_image_id TEXT REFERENCES images(id);
ALTER TABLE products ADD COLUMN photo_image_id TEXT REFERENCES images(id);
