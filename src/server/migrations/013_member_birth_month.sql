-- 生日禮（ADR 0021）：只保存生日月份，不保存完整生日。沒有資料時是 NULL。
ALTER TABLE members ADD COLUMN birth_month INTEGER CHECK (birth_month BETWEEN 1 AND 12);
