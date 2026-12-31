import { createHash, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { AdminAccount, Role } from "../shared/roles";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { wallClock } from "./settings";

const SESSION_HOURS = 8;
const KEY_LENGTH = 32;

/** 示範帳號（ADR 0035）。密碼刻意從寬，登入只示範流程；放入真實資料前必須更換 */
const demoAccounts: readonly AdminAccount[] = [
  { id: "ep01", role: "editor" },
  { id: "ep02", role: "editor" },
  { id: "mb01", role: "admin" },
];
export const DEMO_PASSWORD = "000";

const deriveKey = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, KEY_LENGTH).toString("hex")}`;
}

async function matches(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  return timingSafeEqual(await deriveKey(password, salt, KEY_LENGTH), Buffer.from(key, "hex"));
}

export function createAccount(db: Db, account: AdminAccount, password: string): void {
  insertAccount(db, account, hashPassword(password));
}

function insertAccount(db: Db, { id, role }: AdminAccount, passwordHash: string): void {
  db.prepare("INSERT INTO admin_accounts (id, role, password_hash) VALUES (?, ?, ?)").run(id, role, passwordHash);
}

/** 雜湊刻意算得慢，同一個程序重建示範資料時不重算 */
let demoHashes: string[] | undefined;

/** 資料庫還沒有帳號時建立示範帳號；升級既有的資料庫時，不必重建示範資料也能登入 */
export function ensureDemoAccounts(db: Db): void {
  if (db.prepare("SELECT 1 FROM admin_accounts LIMIT 1").get()) return;
  demoHashes ??= demoAccounts.map(() => hashPassword(DEMO_PASSWORD));
  demoAccounts.forEach((account, i) => insertAccount(db, account, demoHashes![i]));
}

/** 帳號不存在時也照樣計算一次，不讓回應時間透露帳號是否存在 */
const absentHash = hashPassword(randomBytes(16).toString("hex"));

/** 帳號密碼正確時建立登入狀態；token 只交給瀏覽器，資料庫只留雜湊 */
export async function logIn(db: Db, id: string, password: string): Promise<{ account: AdminAccount; token: string }> {
  const row = db.prepare("SELECT id, role, password_hash AS hash FROM admin_accounts WHERE id = ?").get(id) as
    { id: string; role: Role; hash: string } | undefined;
  const isCorrect = await matches(password, row?.hash ?? absentHash);
  if (!row || !isCorrect) throw new HttpError(401, "帳號或密碼不正確");
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").run(wallClock());
  db.prepare("INSERT INTO admin_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)").run(sha256(token), row.id, wallClock(SESSION_HOURS));
  return { account: { id: row.id, role: row.role }, token };
}

/** 登入狀態屬於哪個帳號；不存在或已過期時是 null */
export function sessionAccount(db: Db, token: string | undefined): AdminAccount | null {
  if (!token) return null;
  return (db.prepare(`SELECT a.id, a.role FROM admin_sessions s JOIN admin_accounts a ON a.id = s.account_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), wallClock()) as AdminAccount | undefined) ?? null;
}

export function logOut(db: Db, token: string | undefined): void {
  if (token) db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(sha256(token));
}
