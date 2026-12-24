import { describe, expect, it } from "vitest";
import { describeChanges } from "./operation-log";

describe("操作紀錄的修改說明", () => {
  it("列出修改前後的內容，空的內容寫成空白", () => {
    expect(describeChanges([{ label: "獎勵點數", before: "50", after: "60" }, { label: "簡介", before: "", after: "新簡介" }]))
      .toBe("修改：獎勵點數（「50」→「60」）、簡介（空白→「新簡介」）");
  });
  it("沒有前後內容的欄位只寫名稱；太長的內容截斷", () => {
    expect(describeChanges([{ label: "營業時間" }])).toBe("修改：營業時間");
    expect(describeChanges([{ label: "文案", before: "a", after: "b".repeat(300) }])).toBe(`修改：文案（「a」→「${"b".repeat(200)}…」）`);
  });
});
