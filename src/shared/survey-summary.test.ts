import { describe, expect, it } from "vitest";
import { acceptSummary, maskPersonalData, tallyChoices, uncitedResponses } from "./survey-summary";

describe("問卷原文的去識別化", () => {
  it.each([
    ["有活動請打 0912-345-678 通知我", "有活動請打 [已遮蔽] 通知我"],
    ["家裡電話 (02)2345 6789", "家裡電話 [已遮蔽]"],
    ["手機 0912.345.678", "手機 [已遮蔽]"],
    ["全形 ０９１２３４５６７８ 也要遮", "全形 [已遮蔽] 也要遮"],
    ["寄到 coffee.lover@example.com 謝謝", "寄到 [已遮蔽] 謝謝"],
  ])("遮蔽電話與 Email：%s", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("一般意見與短數字（價格、杯數、溫度）保留原樣", () => {
    const text = "燕麥拿鐵 150 元有點貴，一週喝 3 杯，希望 65 度以下";
    expect(maskPersonalData(text)).toBe(text);
  });
});

describe("問卷摘要的覆核規則", () => {
  const responseIds = ["r1", "r2", "r3"];

  it("每項重點都引用同一活動的回覆時才接受，並附上引用數", () => {
    expect(acceptSummary({ points: [
      { title: "甜度偏高", kind: "complaint", responseIds: ["r1", "r3"] },
      { title: "希望增加座位", kind: "complaint", responseIds: ["r2"] },
    ] }, responseIds)).toEqual([
      { title: "甜度偏高", kind: "complaint", responseIds: ["r1", "r3"] },
      { title: "希望增加座位", kind: "complaint", responseIds: ["r2"] },
    ]);
  });

  it("重複引用同一則回覆只算一次", () => {
    expect(acceptSummary({ points: [{ title: "甜度偏高", kind: "complaint", responseIds: ["r1", "r1"] }] }, responseIds))
      .toEqual([{ title: "甜度偏高", kind: "complaint", responseIds: ["r1"] }]);
  });

  it.each([
    [{ points: [{ title: "甜度偏高", kind: "complaint" as const, responseIds: ["r9"] }] }],
    [{ points: [{ title: "甜度偏高", kind: "complaint" as const, responseIds: [] }] }],
  ])("引用不存在的回覆或沒有引用 %j 視為摘要失敗", (output) => {
    expect(acceptSummary(output, responseIds)).toBeNull();
  });

  it("依提到的回覆數由多到少排列，不採用 AI 給的順序", () => {
    const points = acceptSummary({ points: [
      { title: "風味很香", kind: "praise", responseIds: ["r2"] },
      { title: "甜度偏高", kind: "complaint", responseIds: ["r1", "r3"] },
    ] }, responseIds);
    expect(points?.map((p) => p.title)).toEqual(["甜度偏高", "風味很香"]);
  });

  it("列出沒有被任何重點引用的回覆", () => {
    expect(uncitedResponses([{ title: "甜度偏高", kind: "complaint", responseIds: ["r1"] }], responseIds)).toEqual(["r2", "r3"]);
  });

  it("沒有回覆時接受空摘要", () => {
    expect(acceptSummary({ points: [] }, [])).toEqual([]);
  });
});

describe("選擇題統計", () => {
  it("依選項順序計算每題的回答數，沒人選的選項也列出", () => {
    expect(tallyChoices(
      [{ index: 0, kind: "choice", text: "想試喝嗎？", options: [
        { value: "a", label: "想" }, { value: "b", label: "再看看" }, { value: "c", label: "不想" },
      ] }, { index: 1, kind: "text", text: "建議？", options: [] }],
      [["想", "很好"], ["不想", "太甜"], ["想", "不錯"]],
    )).toEqual([{ question: "想試喝嗎？", counts: [
      { label: "想", count: 2 }, { label: "再看看", count: 0 }, { label: "不想", count: 1 },
    ] }]);
  });
});
