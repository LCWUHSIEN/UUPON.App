import { describe, expect, it } from "vitest";
import { checkInProgress } from "./check-in";

describe("簽到進度", () => {
  it.each([
    // 今天 12/20、結束日 12/22：今天還沒簽到，剩 3 天
    [["2026-12-18"], 4, { checkedToday: false, daysLeft: 3, reachable: true }],
    [["2026-12-18"], 5, { checkedToday: false, daysLeft: 3, reachable: false }],
    [["2026-12-18", "2026-12-20"], 4, { checkedToday: true, daysLeft: 2, reachable: true }],
    [["2026-12-18", "2026-12-20"], 5, { checkedToday: true, daysLeft: 2, reachable: false }],
  ] as const)("簽到 %j，要 %i 天 → %j", (dates, required, expected) => {
    expect(checkInProgress(dates, required, "2026-12-20", "2026-12-22")).toMatchObject(expected);
  });
});
