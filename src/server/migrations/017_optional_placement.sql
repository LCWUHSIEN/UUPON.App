-- 版位改成選填，「為你推薦」只由系統挑選（ADR 0027）。原本指定為推薦的活動改成不指定版位，仍列在任務清單。
UPDATE campaigns SET placement = NULL WHERE placement = 'recommended';
