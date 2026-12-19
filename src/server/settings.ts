import type { Db } from "./db";

/** 展示時間（YYYY-MM-DDTHH:MM，台灣當地時間） */
export function getDisplayTime(db: Db): string {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'display_time'").get() as { value: string } | undefined;
  if (row) return row.value;
  const now = new Date(Date.now() + 8 * 3_600_000);
  return now.toISOString().slice(0, 16);
}

export function setDisplayTime(db: Db, value: string): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('display_time', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(value);
}
