import type { Db } from "./db";

/** 展示時間（YYYY-MM-DDTHH:MM，台灣當地時間） */
export function getDisplayTime(db: Db): string {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'display_time'").get() as { value: string } | undefined;
  return row ? row.value : wallClock().slice(0, 16);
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
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('display_time', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(value);
}

/** 管理端的「模擬 AI 失敗」開關，用來展示 AI 失敗時退回關鍵字搜尋 */
export function getAiFailure(db: Db): boolean {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'ai_failure_simulated'").get() as { value: string } | undefined;
  return row?.value === "1";
}

export function setAiFailure(db: Db, enabled: boolean): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('ai_failure_simulated', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(enabled ? "1" : "0");
}
