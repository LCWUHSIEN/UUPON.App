import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Db = Database.Database;

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** 開啟資料庫並套用尚未執行的 migration。 */
export function openDatabase(filename: string): Db {
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrateDatabase(db);
  return db;
}

/**
 * 依檔名順序，執行 schema_migrations 沒有記錄的 migration 檔，每個檔案在自己的交易內執行並記錄檔名。
 * 以檔名記錄進度，所以編號較小的檔案晚合併進來，也會被補執行，已執行的檔案不會重跑。
 * 兩個不同的 migration 若互相依賴，仍須由人安排合併順序。
 */
export function migrateDatabase(db: Db, dir: string = migrationsDir): void {
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL)");
  const record = db.prepare("INSERT OR IGNORE INTO schema_migrations (name, applied_at) VALUES (?, datetime('now'))");
  const hasRecords = db.prepare("SELECT EXISTS (SELECT 1 FROM schema_migrations)").pluck().get() === 1;
  const legacyCount = db.pragma("user_version", { simple: true }) as number;
  if (!hasRecords && legacyCount > 0) {
    // 舊版執行器只記錄「已執行幾個檔案」，且一定是依檔名順序的前幾個。
    db.transaction(() => files.slice(0, legacyCount).forEach((name) => record.run(name)))();
  }

  const isApplied = db.prepare("SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE name = ?)").pluck();
  for (const name of files) {
    if (isApplied.get(name) === 1) continue;
    db.transaction(() => {
      db.exec(readFileSync(join(dir, name), "utf8"));
      record.run(name);
      // 仍維持 user_version = 已執行的檔案數，讓尚未合併這項改動的舊分支能讀懂這個資料庫。
      const count = db.prepare("SELECT count(*) FROM schema_migrations").pluck().get() as number;
      db.pragma(`user_version = ${count}`);
    })();
  }
}
