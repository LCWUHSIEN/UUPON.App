/** 每週營業時間，索引 0 = 星期日；null 表示公休。 */
export type WeeklyHours = ({ open: string; close: string } | null)[];

export const weekdayLabels = ["日", "一", "二", "三", "四", "五", "六"];

/** 展示時間（YYYY-MM-DDTHH:MM）是否在營業時間內；打烊時間當下視為已打烊。 */
export function isOpenAt(hours: WeeklyHours, displayTime: string): boolean {
  const weekday = new Date(`${displayTime.slice(0, 10)}T00:00:00Z`).getUTCDay();
  const today = hours[weekday];
  if (!today) return false;
  const time = displayTime.slice(11, 16);
  return time >= today.open && time < today.close;
}
