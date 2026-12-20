import type { Db } from "./db";

/** 展示時間（YYYY-MM-DDTHH:MM，台灣當地時間） */
export function getDisplayTime(db: Db): string {
  return getSetting(db, "display_time") ?? wallClock().slice(0, 16);
}

/** 展示時間的日期（YYYY-MM-DD），用於判斷活動期間 */
export function displayDate(db: Db): string {
  return getDisplayTime(db).slice(0, 10);
}

/** 真實時間（台灣當地，到秒）。活動紀錄用它，判斷規則則用展示時間。 */
export function wallClock(): string {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 19);
}

export function setDisplayTime(db: Db, value: string): void {
  setSetting(db, "display_time", value);
}

function getSetting(db: Db, key: string): string | undefined {
  return (db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined)?.value;
}

function setSetting(db: Db, key: string, value: string): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, value);
}

/** 管理端的「模擬 AI 失敗」開關，用來展示 AI 失敗時退回關鍵字搜尋 */
export function getAiFailure(db: Db): boolean {
  return getSetting(db, "ai_failure_simulated") === "1";
}

export function setAiFailure(db: Db, enabled: boolean): void {
  setSetting(db, "ai_failure_simulated", enabled ? "1" : "0");
}
