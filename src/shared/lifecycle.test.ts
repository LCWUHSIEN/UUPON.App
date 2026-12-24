import { describe, expect, it } from "vitest";
import { applyAction, canEdit, displayStatus, hasBeenPublished, isActionAvailable, isUpcoming, isVisibleToMembers, type StoredStatus } from "./lifecycle";

describe("活動狀態轉換", () => {
  it.each([
    ["draft", "submit", "pending"],
    ["draft", "approve-and-publish", "published"],
    ["pending", "approve-and-publish", "published"],
    ["pending", "return", "draft"],
    ["draft", "cancel", "cancelled"],
    ["pending", "cancel", "cancelled"],
    ["published", "unschedule", "draft"],
    ["published", "take-down", "taken-down"],
  ] as const)("%s 經 %s 成為 %s", (from, action, to) => {
    expect(applyAction(from, action)).toEqual({ ok: true, status: to });
  });

  it.each([
    ["draft", "take-down"],
    ["published", "approve-and-publish"],
    ["published", "cancel"],
    ["pending", "take-down"],
    ["pending", "unschedule"],
    ["cancelled", "submit"],
    ["taken-down", "approve-and-publish"],
  ] as const)("%s 不能執行 %s", (from, action) => {
    expect(applyAction(from, action).ok).toBe(false);
  });

  it("只有草稿和待審核可以修改", () => {
    const all: StoredStatus[] = ["draft", "pending", "published", "cancelled", "taken-down"];
    expect(all.filter(canEdit)).toEqual(["draft", "pending"]);
  });
});

describe("會員端可見性與顯示狀態", () => {
  const period = { publishDate: null, startDate: "2027-01-10", endDate: "2027-01-31" };

  it.each([
    ["2027-01-09", "scheduled", false],
    ["2027-01-10", "published", true],
    ["2027-01-31", "published", true],
    ["2027-02-01", "ended", false],
  ] as const)("已發布的活動在展示時間 %s 顯示為 %s，會員端可見：%s", (today, shown, visible) => {
    const c = { status: "published" as const, ...period };
    expect(displayStatus(c, today)).toBe(shown);
    expect(isVisibleToMembers(c, today)).toBe(visible);
  });

  it.each([
    ["2027-01-04", "scheduled", false, false],
    ["2027-01-05", "published-not-started", true, true],
    ["2027-01-09", "published-not-started", true, true],
    ["2027-01-10", "published", true, false],
  ] as const)("另訂發布日 1/5：%s 顯示為 %s，看得到：%s，即將開始：%s", (today, shown, visible, upcoming) => {
    const c = { status: "published" as const, ...period, publishDate: "2027-01-05" };
    expect(displayStatus(c, today)).toBe(shown);
    expect(isVisibleToMembers(c, today)).toBe(visible);
    expect(isUpcoming(c, today)).toBe(upcoming);
  });

  it("只有會員還看不到的已排程活動可以取消排程", () => {
    expect(isActionAvailable("unschedule", "scheduled")).toBe(true);
    expect(isActionAvailable("unschedule", "published-not-started")).toBe(false);
    expect(isActionAvailable("take-down", "published")).toBe(true);
  });

  it.each(["draft", "pending", "cancelled", "taken-down"] as const)("%s 的活動在活動期間內也看不到", (status) => {
    expect(isVisibleToMembers({ status, ...period }, "2027-01-15")).toBe(false);
  });
});

describe("活動是否發布過", () => {
  it.each([
    ["draft", false],
    ["pending", false],
    ["cancelled", false],
    ["published", true],
    ["taken-down", true],
  ] as const)("%s → %s", (status, expected) => {
    expect(hasBeenPublished(status)).toBe(expected);
  });
});
