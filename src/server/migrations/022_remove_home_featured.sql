-- 移除「首頁精選」版位（ADR 0038）。原本設為首頁精選的活動改成不指定版位，狀態與內容不變，仍列在任務清單。
UPDATE campaigns SET placement = NULL WHERE placement = 'home-featured';
