import { describe, expect, it } from "vitest";
import { taskGrantEligibility } from "./task-verification";
import { MAX_SURVEY_QUESTIONS, SURVEY_TEXT_MAX, taskTemplates } from "./templates";

const campaign = {
  status: "published" as const,
  publishDate: null,
  startDate: "2026-12-20",
  endDate: "2026-12-31",
  templateId: "survey",
  templateFields: { questions: ["新品有興趣嗎？"] },
  reward: 50,
  quota: 2,
  budget: 100,
};
const unused = { claimed: false, issuedCount: 0, issuedPoints: 0, invited: true };
const today = "2026-12-20";

describe("共用發點資格", () => {
  it.each([campaign.startDate, campaign.endDate])("活動首尾日期 %s 都可參與", (date) => {
    expect(taskGrantEligibility(campaign, date, unused)).toBe("eligible");
  });

  it.each([
    { status: "draft" as const },
    { status: "taken-down" as const },
    { startDate: null },
    { endDate: null },
    { startDate: "2026-12-21" },
  ])("活動無效期間或狀態 %j 不能發點", (override) => {
    expect(taskGrantEligibility({ ...campaign, ...override }, today, unused)).toBe("inactive");
  });

  it("名額及預算可剛好用盡，超過任一上限就拒絕", () => {
    expect(taskGrantEligibility(campaign, today, { ...unused, claimed: false, issuedCount: 1, issuedPoints: 50 })).toBe("eligible");
    expect(taskGrantEligibility(campaign, today, { ...unused, claimed: false, issuedCount: 2, issuedPoints: 50 })).toBe("quota-exhausted");
    expect(taskGrantEligibility(campaign, today, { ...unused, claimed: false, issuedCount: 1, issuedPoints: 51 })).toBe("budget-insufficient");
    expect(taskGrantEligibility(campaign, today, { ...unused, claimed: true, issuedCount: 2, issuedPoints: 100 })).toBe("already-claimed");
  });

  it("看得到預告但還沒到開始日，或不是邀請對象，都不能發點", () => {
    expect(taskGrantEligibility({ ...campaign, startDate: "2026-12-21", publishDate: today }, today, unused)).toBe("not-started");
    expect(taskGrantEligibility(campaign, today, { ...unused, invited: false })).toBe("not-invited");
  });

  it("品牌問卷與指定消費可沿用同一個發點資格函式", () => {
    expect(taskGrantEligibility({
      ...campaign, templateId: "purchase", templateFields: { minSpend: 150 },
    }, today, unused)).toBe("eligible");
    expect(taskGrantEligibility({ ...campaign, reward: 50.5 }, today, unused)).toBe("invalid-task");
    expect(taskGrantEligibility({ ...campaign, templateFields: { questions: [] } }, today, unused)).toBe("invalid-task");
  });
});

describe("品牌問卷的模擬回覆", () => {
  const survey = () => taskTemplates.survey.survey!;
  const fields = { questions: ["  你想試喝季節新品嗎？  ", "", 23, "你想試吃新品甜點嗎？"] };

  it("依正規化後的題目順序保存模擬回覆文字", () => {
    expect(survey().verify(fields, [
      { questionIndex: 1, optionId: "unsure" },
      { questionIndex: 0, optionId: "interested" },
    ])).toEqual({ questions: ["你想試喝季節新品嗎？", "你想試吃新品甜點嗎？"], answers: ["我會想試試看", "我想再了解"] });
  });

  it.each([
    [],
    [{ questionIndex: 0, optionId: "interested" }],
    [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 0, optionId: "unsure" }],
    [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, optionId: "" }],
    [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, optionId: "沒有這個選項" }],
    [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 2, optionId: "unsure" }],
  ])("缺答、重複或未允許的答案 %j 不能通過", (...answers) => {
    expect(survey().verify(fields, answers)).toBeNull();
  });
});

describe("品牌問卷：每一題可以有自己的選項", () => {
  const template = taskTemplates.survey;
  const habit = { text: " 你平常會自備購物袋嗎？ ", options: ["每次都會", " 偶爾 ", "", "從不"] };

  it("會員看到這一題自己的選項；沒有設定選項的題目用預設選項", () => {
    const [first, second] = template.survey!.questions({ questions: [habit, "你想試喝季節新品嗎？"] });
    expect(first).toMatchObject({ index: 0, kind: "choice", text: "你平常會自備購物袋嗎？" });
    expect(first.options.map((o) => o.label)).toEqual(["每次都會", "偶爾", "從不"]);
    expect(second.options.map((o) => o.label)).toEqual(["我會想試試看", "我想再了解", "目前沒有興趣"]);
  });

  it("保存會員選的選項文字；別題的選項不能通過", () => {
    const fields = { questions: [habit, "你想試喝季節新品嗎？"] };
    const [first] = template.survey!.questions(fields);
    expect(template.survey!.verify(fields, [{ questionIndex: 0, optionId: first.options[1].value }, { questionIndex: 1, optionId: "unsure" }]))
      .toEqual({ questions: ["你平常會自備購物袋嗎？", "你想試喝季節新品嗎？"], answers: ["偶爾", "我想再了解"] });
    expect(template.survey!.verify(fields, [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, optionId: "unsure" }])).toBeNull();
  });

  it("把預設選項原樣寫出來時，選項代號和預設相同", () => {
    const [question] = template.survey!.questions({ questions: [{ text: "你想試喝嗎？", options: ["我會想試試看", "我想再了解", "目前沒有興趣"] }] });
    expect(question.options.map((o) => o.value)).toEqual(["interested", "unsure", "not-interested"]);
  });

  it.each([
    [["每次都會"], "「你平常會自備購物袋嗎？」的選項要有 2 到 6 個"],
    [[], "「你平常會自備購物袋嗎？」的選項要有 2 到 6 個"],
    [["1", "2", "3", "4", "5", "6", "7"], "「你平常會自備購物袋嗎？」的選項要有 2 到 6 個"],
    [["偶爾", "偶爾 "], "「你平常會自備購物袋嗎？」的選項不能重複"],
    [["偶爾", "很".repeat(21)], "「你平常會自備購物袋嗎？」的選項每個最多 20 字"],
  ])("選項 %j 不符合限制時說明原因", (options, message) => {
    expect(template.checkFields({ questions: [{ ...habit, options }] })).toEqual([message]);
  });

  it("題目空白的不算一題", () => {
    expect(template.checkFields({ questions: [{ text: "  ", options: [] }] })).toEqual(["品牌問卷至少要有 1 題"]);
    expect(template.checkFields({ questions: [habit] })).toEqual([]);
  });
});

describe("品牌問卷的開放式題目", () => {
  const template = taskTemplates.survey;
  const fields = { questions: ["你想試喝冬季新品嗎？"], openQuestions: ["  你對新品有什麼想法？ ", ""] };

  it("選擇題在前、開放式題目在後，開放式題目沒有選項", () => {
    expect(template.survey!.questions(fields)).toEqual([
      { index: 0, kind: "choice", text: "你想試喝冬季新品嗎？", options: expect.any(Array) },
      { index: 1, kind: "text", text: "你對新品有什麼想法？", options: [] },
    ]);
  });

  it("保存會員填寫的文字（去掉前後空白）", () => {
    expect(template.survey!.verify(fields, [
      { questionIndex: 0, optionId: "interested" },
      { questionIndex: 1, text: "  希望甜度可以再低一點 " },
    ])).toEqual({
      questions: ["你想試喝冬季新品嗎？", "你對新品有什麼想法？"],
      answers: ["我會想試試看", "希望甜度可以再低一點"],
    });
  });

  it.each([
    [{ questionIndex: 1, text: "   " }],
    [{ questionIndex: 1, text: "太".repeat(SURVEY_TEXT_MAX + 1) }],
    [{ questionIndex: 1, optionId: "interested" }],
  ])("空白、過長或用選項回答開放式題目 %j 不能通過", (answer) => {
    expect(template.survey!.verify(fields, [{ questionIndex: 0, optionId: "interested" }, answer])).toBeNull();
  });

  it("選擇題不能用文字回答", () => {
    expect(template.survey!.verify(fields, [
      { questionIndex: 0, text: "我會想試試看" },
      { questionIndex: 1, text: "很好喝" },
    ])).toBeNull();
  });

  it("可以只有開放式題目；兩種題目合計不能超過題數上限", () => {
    expect(template.checkFields({ openQuestions: ["有什麼建議？"] })).toEqual([]);
    expect(template.checkFields({
      questions: Array.from({ length: 6 }, (_, i) => `選擇題 ${i}`),
      openQuestions: Array.from({ length: 5 }, (_, i) => `開放題 ${i}`),
    })).toEqual([`品牌問卷最多 ${MAX_SURVEY_QUESTIONS} 題`]);
  });

  it("完成條件只寫題數", () => {
    expect(template.requirement(fields)).toBe(`回答 ${template.survey!.questions(fields).length} 題問卷。`);
    expect(template.requirement({ questions: ["只有選擇題"] })).toBe("回答 1 題問卷。");
  });
});
