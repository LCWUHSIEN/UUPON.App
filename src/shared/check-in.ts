import { periodDays } from "./schedule";

export interface CheckInProgress {
  /** 已簽到的日期，由舊到新 */
  dates: string[];
  requiredDays: number;
  checkedToday: boolean;
  /** 從今天起到結束日還能簽到幾天（今天已簽到就不算） */
  daysLeft: number;
  /** 剩下的天數每天都簽到，能不能集滿 */
  reachable: boolean;
}

/** 簽到不必連續，活動期間內累計滿 requiredDays 天就完成 */
export function checkInProgress(dates: readonly string[], requiredDays: number, today: string, endDate: string): CheckInProgress {
  const checkedToday = dates.includes(today);
  const daysLeft = today > endDate ? 0 : periodDays(today, endDate) - (checkedToday ? 1 : 0);
  return { dates: [...dates].sort(), requiredDays, checkedToday, daysLeft, reachable: dates.length + daysLeft >= requiredDays };
}
