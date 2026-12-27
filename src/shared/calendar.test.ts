import { describe, expect, it } from "vitest";
import { addMonths, layoutBars, monthWeeks, timelineDays } from "./calendar";

describe("活動月曆", () => {
  it("一個月從星期日排到星期六，補上前後月的日期", () => {
    const weeks = monthWeeks("2027-01");
    expect(weeks).toHaveLength(6);
    expect(weeks[0][0]).toBe("2026-12-27");
    expect(weeks[5][6]).toBe("2027-02-06");
    expect(monthWeeks("2026-02")).toHaveLength(4);
  });
  it("換月會跨年", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
  });
  it("重疊的活動排在不同列，跨週的標出延續", () => {
    const week = monthWeeks("2027-01")[1];
    const item = (id: string, from: string, to: string) => ({ id, from, to });
    expect(layoutBars(week, [item("a", "2027-01-01", "2027-01-05"), item("b", "2027-01-05", "2027-01-20"), item("c", "2027-01-06", "2027-01-07"), item("d", "2027-02-01", "2027-02-02")])).toEqual([
      { id: "a", start: 0, end: 2, lane: 0, continuesBefore: true, continuesAfter: false },
      { id: "b", start: 2, end: 6, lane: 1, continuesBefore: false, continuesAfter: true },
      { id: "c", start: 3, end: 4, lane: 0, continuesBefore: false, continuesAfter: false },
    ]);
  });
  it("時間軸從月初起連續 9 週；同一列可以接著排不重疊的活動", () => {
    const days = timelineDays("2026-12");
    expect([days[0], days.at(-1), days.length]).toEqual(["2026-12-01", "2027-02-01", 63]);
    expect(layoutBars(days, [{ id: "a", from: "2026-11-20", to: "2026-12-05" }, { id: "b", from: "2026-12-10", to: "2027-03-01" }])).toEqual([
      { id: "a", start: 0, end: 4, lane: 0, continuesBefore: true, continuesAfter: false },
      { id: "b", start: 9, end: 62, lane: 0, continuesBefore: false, continuesAfter: true },
    ]);
  });
});
