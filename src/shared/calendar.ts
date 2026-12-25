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

export interface CalendarSpan { id: string; from: string; to: string }
export interface WeekBar { id: string; start: number; end: number; lane: number; continuesBefore: boolean; continuesAfter: boolean }

/** 一週內每個活動佔哪幾天、排在第幾列；日期重疊的活動不會排在同一列 */
export function layoutWeek(week: string[], spans: CalendarSpan[]): WeekBar[] {
  const laneEnds: number[] = [];
  return spans
    .filter((s) => s.from <= week[6] && s.to >= week[0] && s.from <= s.to)
    .sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to) || a.id.localeCompare(b.id))
    .map((s) => {
      const start = s.from <= week[0] ? 0 : week.indexOf(s.from);
      const end = s.to >= week[6] ? 6 : week.indexOf(s.to);
      const free = laneEnds.findIndex((last) => last < start);
      const lane = free === -1 ? laneEnds.length : free;
      laneEnds[lane] = end;
      return { id: s.id, start, end, lane, continuesBefore: s.from < week[0], continuesAfter: s.to > week[6] };
    });
}
