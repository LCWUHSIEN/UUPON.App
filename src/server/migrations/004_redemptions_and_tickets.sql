CREATE TABLE redemption_items (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  kind TEXT NOT NULL CHECK (kind IN ('product', 'coupon')),
  title TEXT NOT NULL,
  point_cost INTEGER NOT NULL CHECK (typeof(point_cost) = 'integer' AND point_cost > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  featured_rank INTEGER,
  ticket_expires_on TEXT CHECK (
    ticket_expires_on IS NULL OR (
      date(ticket_expires_on, '+0 days') IS NOT NULL
      AND date(ticket_expires_on, '+0 days') = ticket_expires_on
    )
  )
);

CREATE TABLE redemption_item_stores (
  item_id TEXT NOT NULL REFERENCES redemption_items(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  PRIMARY KEY (item_id, store_id)
);

CREATE TABLE redemptions (
  id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  item_id TEXT NOT NULL REFERENCES redemption_items(id),
  brand_id TEXT NOT NULL REFERENCES brands(id),
  request_id TEXT NOT NULL,
  point_transaction_id TEXT NOT NULL UNIQUE REFERENCES point_transactions(id),
  points_spent INTEGER NOT NULL CHECK (typeof(points_spent) = 'integer' AND points_spent > 0),
  item_name TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (member_id, request_id)
);

CREATE INDEX redemptions_member_history ON redemptions (member_id, at, id);

CREATE TABLE tickets (
  id TEXT PRIMARY KEY NOT NULL,
  redemption_id TEXT NOT NULL UNIQUE REFERENCES redemptions(id),
  status TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'used')),
  expires_on TEXT CHECK (
    expires_on IS NULL OR (date(expires_on, '+0 days') IS NOT NULL AND date(expires_on, '+0 days') = expires_on)
  )
);

CREATE TABLE ticket_stores (
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  PRIMARY KEY (ticket_id, store_id)
);

-- 舊版展示庫已有固定產品及門市時，升級後可直接使用商城，保留既有點數。
WITH demo_items (id, product_id, kind, title, point_cost, featured_rank, required_stores) AS (
  VALUES
    ('redemption-cloudbean-latte', 'product-cloudbean-latte', 'coupon', '雲豆咖啡燕麥拿鐵兌換券', 40, 1, 2),
    ('redemption-cloudbean-beans', 'product-cloudbean-beans', 'product', '雲豆咖啡季節單品豆', 60, NULL, 1)
)
INSERT INTO redemption_items (id, product_id, kind, title, point_cost, featured_rank, ticket_expires_on)
SELECT d.id, d.product_id, d.kind, d.title, d.point_cost, d.featured_rank, '2027-01-31'
FROM demo_items d JOIN products p ON p.id = d.product_id AND p.brand_id = 'brand-cloudbean'
WHERE d.required_stores = (
  SELECT count(*) FROM stores s WHERE s.brand_id = p.brand_id
  AND (s.id = 'store-cloudbean-xinyi' OR (d.kind = 'coupon' AND s.id = 'store-cloudbean-daan'))
);

INSERT INTO redemption_item_stores (item_id, store_id)
SELECT i.id, s.id FROM redemption_items i JOIN stores s ON s.brand_id = 'brand-cloudbean'
WHERE i.id IN ('redemption-cloudbean-latte', 'redemption-cloudbean-beans')
AND (s.id = 'store-cloudbean-xinyi' OR (i.kind = 'coupon' AND s.id = 'store-cloudbean-daan'));
