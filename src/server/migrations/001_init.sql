CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE audiences (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

-- hours：JSON 陣列，索引 0 = 星期日；每天為 {"open":"HH:MM","close":"HH:MM"} 或 null（公休）
CREATE TABLE stores (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  lat REAL,
  lng REAL,
  hours TEXT NOT NULL
);

CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  brand_id TEXT REFERENCES brands(id),
  template_id TEXT,
  template_fields TEXT NOT NULL DEFAULT '{}',
  copy TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  end_date TEXT,
  reward INTEGER,
  quota INTEGER,
  budget INTEGER,
  placement TEXT,
  return_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE campaign_stores (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  PRIMARY KEY (campaign_id, store_id)
);

CREATE TABLE campaign_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
