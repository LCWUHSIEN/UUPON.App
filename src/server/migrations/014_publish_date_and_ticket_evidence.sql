-- 排程發布（ADR 0023）：會員開始看得到活動的日期；NULL 表示和開始日同一天。
ALTER TABLE campaigns ADD COLUMN publish_date TEXT;

-- 用券回饋與好友同享（ADR 0024）以展示時間判斷活動期間，所以核銷與領取都要記下當時的展示時間。
-- 既有紀錄沒有保存展示時間，以實際時間代替。
ALTER TABLE ticket_uses ADD COLUMN display_time TEXT;
UPDATE ticket_uses SET display_time = substr(at, 1, 16);
ALTER TABLE ticket_gifts ADD COLUMN claimed_display_time TEXT;
UPDATE ticket_gifts SET claimed_display_time = substr(closed_at, 1, 16) WHERE status = 'claimed';
