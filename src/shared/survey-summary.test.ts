import { describe, expect, it } from "vitest";
import { checkSurveySummary } from "./survey-summary";
import { taskTemplates } from "./templates";

const responses = [{ id: "a", text: "口味很好" }, { id: "b", text: "有點貴" }];

describe("問卷摘要輸出檢查", () => {
  it("接受每個重點都有存在的原文支持的輸出，並去除重複的回覆編號", () => {
    expect(checkSurveySummary([{ text: "口味受肯定", responseIds: ["a", "a"] }], responses))
      .toEqual([{ text: "口味受肯定", responseIds: ["a"] }]);
  });

  it("拒絕格式錯誤、沒有支持原文或引用不存在回覆的輸出", () => {
    for (const bad of [null, [], "摘要", [{ text: "x" }], [{ text: "x", responseIds: [] }],
      [{ text: "x", responseIds: ["missing"] }], [{ text: "", responseIds: ["a"] }],
      [{ text: "x", responseIds: ["a"], extra: 1 }]]) {
      expect(checkSurveySummary(bad, responses)).toBeNull();
    }
  });
});

describe("品牌問卷的文字題", () => {
  const survey = taskTemplates.survey;
  const fields = { questions: ["想試喝嗎？"], openQuestions: ["有什麼建議？"] };
  const choice = { questionIndex: 0, optionId: "interested" };

  it("題目依序列出選擇題與文字題", () => {
    expect(survey.survey?.questions(fields).map(({ index, kind }) => [index, kind])).toEqual([[0, "choice"], [1, "text"]]);
  });

  it("文字題選填：省略存成空字串，有填則去除前後空白", () => {
    expect(survey.survey?.verify(fields, [choice])?.answers).toEqual(["我會想試試看", ""]);
    expect(survey.survey?.verify(fields, [choice, { questionIndex: 1, text: "  好喝  " }])?.answers)
      .toEqual(["我會想試試看", "好喝"]);
  });

  it("選擇題必答；文字題過長、題號重複或超出範圍都拒絕", () => {
    expect(survey.survey?.verify(fields, [{ questionIndex: 1, text: "好" }])).toBeNull();
    expect(survey.survey?.verify(fields, [choice, { questionIndex: 1, text: "字".repeat(201) }])).toBeNull();
    expect(survey.survey?.verify(fields, [choice, choice])).toBeNull();
    expect(survey.survey?.verify(fields, [choice, { questionIndex: 2, text: "x" }])).toBeNull();
  });

  it("至少 1 題選擇題，兩種題目合計不超過 10 題", () => {
    expect(survey.checkFields({ questions: [], openQuestions: ["a"] })).not.toEqual([]);
    expect(survey.checkFields({ questions: Array(6).fill("q"), openQuestions: Array(5).fill("o") })).not.toEqual([]);
    expect(survey.checkFields(fields)).toEqual([]);
  });
});
