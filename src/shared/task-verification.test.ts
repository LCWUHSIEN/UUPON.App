import { describe, expect, it } from "vitest";
import { taskGrantEligibility } from "./task-verification";
import { taskTemplates } from "./templates";

const campaign = {
  status: "published" as const,
  startDate: "2026-12-20",
  endDate: "2026-12-31",
  templateId: "survey",
  templateFields: { questions: ["新品有興趣嗎？"] },
  reward: 50,
  quota: 2,
  budget: 100,
};
const unused = { claimed: false, issuedCount: 0, issuedPoints: 0 };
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
    expect(taskGrantEligibility(campaign, today, { claimed: false, issuedCount: 1, issuedPoints: 50 })).toBe("eligible");
    expect(taskGrantEligibility(campaign, today, { claimed: false, issuedCount: 2, issuedPoints: 50 })).toBe("quota-exhausted");
    expect(taskGrantEligibility(campaign, today, { claimed: false, issuedCount: 1, issuedPoints: 51 })).toBe("budget-insufficient");
    expect(taskGrantEligibility(campaign, today, { claimed: true, issuedCount: 2, issuedPoints: 100 })).toBe("already-claimed");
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
