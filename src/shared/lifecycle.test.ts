import { describe, expect, it } from "vitest";
import { applyAction, availableActions, canEdit, canEditAs, canRequestAutoPublish, displayStatus, hasBeenPublished, isVisibleToMembers, type StoredStatus } from "./lifecycle";

describe("活動狀態轉換", () => {
  it.each([
    ["draft", "submit", "pending"],
    ["pending", "approve-and-publish", "published"],
    ["pending", "return", "draft"],
    ["draft", "cancel", "cancelled"],
    ["pending", "cancel", "cancelled"],
    ["published", "take-down", "taken-down"],
  ] as const)("%s 經 %s 成為 %s", (from, action, to) => {
    expect(applyAction(from, action)).toEqual({ ok: true, status: to });
  });

  it.each([
    ["draft", "approve-and-publish"],
    ["draft", "take-down"],
    ["published", "approve-and-publish"],
    ["published", "cancel"],
    ["pending", "take-down"],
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
  const period = { startDate: "2027-01-10", endDate: "2027-01-31" };

  it.each([
    ["2027-01-09", "published-not-started", false],
    ["2027-01-10", "published", true],
    ["2027-01-31", "published", true],
    ["2027-02-01", "ended", false],
  ] as const)("已發布的活動在展示時間 %s 顯示為 %s，會員端可見：%s", (today, shown, visible) => {
    const c = { status: "published" as const, ...period };
    expect(displayStatus(c, today)).toBe(shown);
    expect(isVisibleToMembers(c, today)).toBe(visible);
  });

  it.each(["draft", "pending", "cancelled", "taken-down"] as const)("%s 的活動在活動期間內也看不到", (status) => {
    expect(isVisibleToMembers({ status, ...period }, "2027-01-15")).toBe(false);
  });
});

describe("角色可以做的事", () => {
  it("點鑽人員可以修改草稿，但不能修改待審核的活動；審核者兩者都可以", () => {
    expect(canEditAs("draft", "staff")).toBe(true);
    expect(canEditAs("pending", "staff")).toBe(false);
    expect(canEditAs("pending", "reviewer")).toBe(true);
    expect(canEditAs("published", "reviewer")).toBe(false);
  });

  it("各角色在各狀態可以執行的動作", () => {
    expect(availableActions("draft", "staff")).toEqual(["submit", "cancel"]);
    expect(availableActions("pending", "staff")).toEqual(["cancel"]);
    expect(availableActions("pending", "reviewer")).toEqual(["approve-and-publish", "return", "cancel"]);
    expect(availableActions("published", "staff")).toEqual(["take-down"]);
    expect(availableActions("taken-down", "reviewer")).toEqual([]);
  });
});

describe("自動發布的權限", () => {
  it("只有審核者可以要求自動發布，點鑽人員不行", () => {
    expect(canRequestAutoPublish("reviewer")).toBe(true);
    expect(canRequestAutoPublish("staff")).toBe(false);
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
