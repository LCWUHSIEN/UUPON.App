-- 管理端以帳號登入（ADR 0035）：只保存密碼與登入憑證的雜湊，不保存原文
CREATE TABLE admin_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'reviewer', 'editor', 'engineer')),
  password_hash TEXT NOT NULL
);

-- expires_at 是實際時間，不是展示時間
CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
