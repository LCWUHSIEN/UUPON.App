import { weekdayOf } from "./hours";
import { addDays } from "./schedule";

/** 月份（YYYY-MM）加減幾個月 */
export function addMonths(month: string, count: number): string {
  const [year, m] = month.split("-").map(Number);
  const total = year * 12 + (m - 1) + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** 月曆上的每一週：從星期日到星期六的日期，含前後月補滿的日子 */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  const weeks: string[][] = [];
  for (let sunday = addDays(first, -weekdayOf(first)); sunday < next; sunday = addDays(sunday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(sunday, i)));
  }
  return weeks;
}

/** 時間軸一次顯示幾週 */
export const TIMELINE_WEEKS = 9;

/** 時間軸上的每一天：從月份（YYYY-MM）的 1 日起連續 9 週 */
export const timelineDays = (month: string): string[] =>
  Array.from({ length: TIMELINE_WEEKS * 7 }, (_, i) => addDays(`${month}-01`, i));

export interface CalendarSpan { id: string; from: string; to: string }
export interface DayBar { id: string; start: number; end: number; lane: number; continuesBefore: boolean; continuesAfter: boolean }

/** 連續的日期（月曆的一週或整條時間軸）內，每個活動佔哪幾天、排在第幾列；日期重疊的活動不會排在同一列 */
export function layoutBars(days: string[], spans: CalendarSpan[]): DayBar[] {
  const last = days.length - 1;
  const laneEnds: number[] = [];
  return spans
    .filter((s) => s.from <= days[last] && s.to >= days[0] && s.from <= s.to)
    .sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to) || a.id.localeCompare(b.id))
    .map((s) => {
      const start = s.from <= days[0] ? 0 : days.indexOf(s.from);
      const end = s.to >= days[last] ? last : days.indexOf(s.to);
      const free = laneEnds.findIndex((until) => until < start);
      const lane = free === -1 ? laneEnds.length : free;
      laneEnds[lane] = end;
      return { id: s.id, start, end, lane, continuesBefore: s.from < days[0], continuesAfter: s.to > days[last] };
    });
}
