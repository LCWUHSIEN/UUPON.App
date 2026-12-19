-- 品牌類別的固定清單，也作為會員興趣的類別
INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES
  ('coffee', '咖啡', 0),
  ('dining', '餐飲', 1),
  ('bakery', '烘焙甜點', 2),
  ('drinks', '飲料', 3),
  ('retail', '生活零售', 4);
