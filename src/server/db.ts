import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Db = Database.Database;

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** 開啟資料庫並套用尚未執行的 migration（以 user_version 記錄進度）。 */
export function openDatabase(filename: string): Db {
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrateDatabase(db);
  return db;
}

export function migrateDatabase(db: Db): void {
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  const current = db.pragma("user_version", { simple: true }) as number;
  files.slice(current).forEach((file, i) => {
    db.transaction(() => {
      db.exec(readFileSync(join(migrationsDir, file), "utf8"));
      db.pragma(`user_version = ${current + i + 1}`);
    })();
  });
}
