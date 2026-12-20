-- 模擬 POS 交易主檔。展示資料由 seedDemo 建立。
CREATE TABLE pos_transactions (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 100 AND id = trim(id)),
  member_id TEXT NOT NULL REFERENCES members(id),
  brand_id TEXT NOT NULL REFERENCES brands(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  amount_ntd INTEGER NOT NULL CHECK (typeof(amount_ntd) = 'integer' AND amount_ntd BETWEEN 1 AND 9007199254740991),
  occurred_at TEXT NOT NULL CHECK (
    occurred_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'
    AND strftime('%Y-%m-%dT%H:%M', occurred_at, '+0 minutes') IS occurred_at
  ),
  state TEXT NOT NULL CHECK (state IN ('completed', 'voided', 'refunded'))
);

CREATE INDEX pos_transactions_member ON pos_transactions (member_id, occurred_at DESC, id);
