/** 每週營業時間，索引 0 = 星期日；null 表示公休。 */
export type WeeklyHours = ({ open: string; close: string } | null)[];

export const weekdayLabels = ["日", "一", "二", "三", "四", "五", "六"];
/** 由星期一開始列出時的索引順序 */
export const weekdayDisplayOrder = [1, 2, 3, 4, 5, 6, 0];
export const defaultDayHours = { open: "09:00", close: "18:00" };

/** 日期或時間（YYYY-MM-DD 開頭）是星期幾，0 = 星期日 */
export const weekdayOf = (date: string): number => new Date(`${date.slice(0, 10)}T00:00:00Z`).getUTCDay();

/** 例如「每天」「週一二三四五」 */
export const weekdaysText = (days: readonly number[]): string =>
  days.length === 7 ? "每天" : `週${weekdayDisplayOrder.filter((d) => days.includes(d)).map((d) => weekdayLabels[d]).join("")}`;

/** 展示時間（YYYY-MM-DDTHH:MM）是否在營業時間內；打烊時間當下視為已打烊。 */
export function isOpenAt(hours: WeeklyHours, displayTime: string): boolean {
  const today = hours[weekdayOf(displayTime)];
  if (!today) return false;
  const time = displayTime.slice(11, 16);
  return time >= today.open && time < today.close;
}

/** 一行文字的每週營業時間，時間相同的日子寫在一起，例如「週一公休、週二三四五六日 09:00–18:00」 */
export function weeklyHoursText(hours: WeeklyHours): string {
  const days = new Map<string, string>();
  for (const i of weekdayDisplayOrder) {
    const day = hours[i];
    const text = day ? ` ${day.open}–${day.close}` : "公休";
    days.set(text, (days.get(text) ?? "") + weekdayLabels[i]);
  }
  return [...days].map(([text, names]) => (names.length === 7 ? `每天${text}` : `週${names}${text}`)).join("、");
}
