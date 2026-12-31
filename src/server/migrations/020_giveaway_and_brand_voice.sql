-- 活動的贈品資訊整組選填，只是給會員看的說明，不管理庫存與發放；三個欄位都是 NULL 表示沒有贈品（#79）
ALTER TABLE campaigns ADD COLUMN giveaway_name TEXT;
ALTER TABLE campaigns ADD COLUMN giveaway_quantity INTEGER;
ALTER TABLE campaigns ADD COLUMN giveaway_pickup TEXT;
-- 品牌語氣選填，產生活動文案時沿用；空字串表示沒有填寫
ALTER TABLE brands ADD COLUMN voice TEXT NOT NULL DEFAULT '';
