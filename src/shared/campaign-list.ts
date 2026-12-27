import type { DisplayStatus } from "./lifecycle";
import { daysBetween, effectivePublishDate, type Schedule } from "./schedule";

/** 剩幾天以內算快結束 */
export const ENDING_SOON_DAYS = 7;

type Listed = Schedule & { displayStatus: DisplayStatus };

/** 會員看得到、而且快結束的活動還剩幾天，最後一天是 0；其他活動是 null */
export function endingInDays({ displayStatus, endDate }: Listed, today: string): number | null {
  if (displayStatus !== "published" || !endDate) return null;
  const days = daysBetween(today, endDate);
  return days <= ENDING_SOON_DAYS ? days : null;
}

/** 活動清單的順序：待審核、草稿、快結束的、已排程、其他已發布，最後是不在進行的。同一組內期限近的在前，沒有期限的維持原本順序。 */
export function sortByTodo<T extends Listed>(campaigns: readonly T[], today: string): T[] {
  const place = (c: T): [group: number, due: string] => {
    if (c.displayStatus === "pending") return [0, effectivePublishDate(c) ?? "9999"];
    if (c.displayStatus === "draft") return [1, ""];
    if (endingInDays(c, today) !== null) return [2, c.endDate!];
    if (c.displayStatus === "scheduled") return [3, effectivePublishDate(c)!];
    return [c.displayStatus === "published" || c.displayStatus === "published-not-started" ? 4 : 5, ""];
  };
  return campaigns.map((c) => ({ c, at: place(c) }))
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1].localeCompare(b.at[1])).map(({ c }) => c);
}
