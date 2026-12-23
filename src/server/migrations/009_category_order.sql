-- 品牌類別依名稱字數由少到多排列；字數相同時維持原本順序
UPDATE categories SET sort_order = CASE id
  WHEN 'coffee' THEN 0
  WHEN 'dining' THEN 1
  WHEN 'drinks' THEN 2
  WHEN 'bakery' THEN 3
  WHEN 'retail' THEN 4
  ELSE sort_order END;
