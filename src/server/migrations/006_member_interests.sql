-- 會員選擇的興趣（以品牌類別表示），供任務推薦使用
CREATE TABLE member_interests (
  member_id TEXT NOT NULL REFERENCES members(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  PRIMARY KEY (member_id, category_id)
);
