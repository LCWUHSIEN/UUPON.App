import type { Db } from "./db";

/** 展示時間（YYYY-MM-DDTHH:MM，台灣當地時間） */
export function getDisplayTime(db: Db): string {
  return getSetting(db, "display_time") ?? wallClock().slice(0, 16);
}

/** 展示時間的日期（YYYY-MM-DD），用於判斷活動期間 */
export function displayDate(db: Db): string {
  return getDisplayTime(db).slice(0, 10);
}

/** 真實時間（台灣當地，到秒），可以往後推幾小時。紀錄與登入期限用它，判斷規則則用展示時間。 */
export function wallClock(hoursLater = 0): string {
  return new Date(Date.now() + (8 + hoursLater) * 3_600_000).toISOString().slice(0, 19);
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
