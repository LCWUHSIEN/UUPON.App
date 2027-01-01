-- 新增「美妝」與「汽車」品牌類別（#76）。依名稱字數由少到多排列，字數相同時新的排在後面。
INSERT INTO categories (id, name, sort_order) VALUES ('beauty', '美妝', 3), ('auto', '汽車', 4);
UPDATE categories SET sort_order = 5 WHERE id = 'bakery';
UPDATE categories SET sort_order = 6 WHERE id = 'retail';
