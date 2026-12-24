import { describe, expect, it } from "vitest";
import { addDays, approvalUrgency, effectivePublishDate, periodDays, publishPlan, rescheduleLateStart } from "./schedule";

const today = "2026-12-20";
const s = { publishDate: "2026-12-10", startDate: "2026-12-15", endDate: "2026-12-28" };

describe("日期", () => {
  it("加天數可以跨月跨年；期間天數含首尾", () => {
    expect(addDays("2026-12-25", 13)).toBe("2027-01-07");
    expect(periodDays("2026-12-25", "2026-12-25")).toBe(1);
  });
  it("沒有指定發布日時就是開始日", () => {
    expect(effectivePublishDate({ ...s, publishDate: null })).toBe("2026-12-15");
    expect(effectivePublishDate(s)).toBe("2026-12-10");
  });
});

describe("開始日已過才核准", () => {
  it("今天開始：結束日不變", () => {
    expect(rescheduleLateStart(s, today, "start-today")).toEqual({ publishDate: null, startDate: today, endDate: "2026-12-28" });
  });
  it("整段順延：天數不變", () => {
    const shifted = rescheduleLateStart(s, today, "shift");
    expect(shifted).toEqual({ publishDate: null, startDate: today, endDate: "2027-01-02" });
    expect(periodDays(shifted.startDate!, shifted.endDate!)).toBe(periodDays(s.startDate, s.endDate));
  });
  it("開始日就是今天或還沒到，不調整", () => {
    const future = { ...s, startDate: today };
    expect(rescheduleLateStart(future, today, "shift")).toBe(future);
  });
});

describe("待審核的逾期提醒", () => {
  it.each([
    ["2026-12-24", null],
    ["2026-12-23", "soon"],
    ["2026-12-20", "soon"],
    ["2026-12-19", "overdue"],
  ] as const)("發布日 %s → %s", (publishDate, expected) => {
    expect(approvalUrgency({ ...s, publishDate, status: "pending" }, today)).toBe(expected);
  });
  it("只提醒待審核的活動", () => {
    expect(approvalUrgency({ ...s, status: "draft" }, today)).toBeNull();
  });
});

it.each([
  [{ publishDate: "2026-12-28", startDate: "2026-12-31" }, "將於 2026-12-28 發布，2026-12-31 開始"],
  [{ publishDate: null, startDate: "2026-12-31" }, "將於 2026-12-31 發布並開始"],
  [{ publishDate: today, startDate: "2026-12-31" }, "會立即發布，2026-12-31 開始"],
  [{ publishDate: null, startDate: today }, "會立即發布並開始"],
] as const)("發布計畫 %j", (dates, text) => {
  expect(publishPlan({ ...dates, endDate: "2027-01-31" }, today)).toBe(text);
});
