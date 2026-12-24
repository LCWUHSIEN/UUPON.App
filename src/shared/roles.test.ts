import { describe, expect, it } from "vitest";
import { availableActions, can, mayPerform, type Role } from "./roles";
import type { StoredStatus } from "./lifecycle";

describe("各角色可以對活動做的事", () => {
  const review = ["approve-and-publish", "return", "cancel"];
  it.each<[Role, StoredStatus, string[]]>([
    ["admin", "draft", ["approve-and-publish", "cancel"]],
    ["admin", "pending", review],
    ["admin", "published", ["take-down"]],
    ["admin", "cancelled", []],
    ["admin", "taken-down", []],
    ["reviewer", "draft", []],
    ["reviewer", "pending", review],
    ["reviewer", "published", ["take-down"]],
    ["editor", "draft", ["submit", "cancel"]],
    ["editor", "pending", ["cancel"]],
    ["editor", "published", []],
    ["engineer", "draft", []],
    ["engineer", "pending", []],
    ["engineer", "published", []],
  ])("%s 對 %s 的活動：%j", (role, status, actions) => {
    expect(availableActions(status, role)).toEqual(actions);
  });

  it("已排程的活動，管理者與審核者可以取消排程，編輯不行", () => {
    expect(availableActions("published", "admin", "scheduled")).toEqual(["unschedule", "take-down"]);
    expect(availableActions("published", "reviewer", "scheduled")).toEqual(["unschedule", "take-down"]);
    expect(availableActions("published", "editor", "scheduled")).toEqual([]);
  });

  it("編輯不能發布，審核者不能修改，工程人員只能排查", () => {
    expect(mayPerform("editor", "pending", "approve-and-publish")).toBe(false);
    expect(can("editor", "campaign-review")).toBe(false);
    expect(can("reviewer", "campaign-edit")).toBe(false);
    expect(can("engineer", "issues-view")).toBe(true);
    expect(can("engineer", "campaign-edit") || can("engineer", "catalog-edit")).toBe(false);
  });
});
