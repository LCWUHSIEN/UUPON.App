import { describe, expect, it } from "vitest";
import { tallyOpinions, distribution, acceptSummary, groupOpinions, groupTitle, maskPersonalData, overlappingOpinions, type Opinion, tallyChoices, uncitedResponses } from "./survey-summary";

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

  it("價格的不滿意和希望有優惠的建議分成兩個重點，建議不會被標成不滿意", () => {
    const groups = groupOpinions([
      { responseId: "r1", quote: "一杯 150 元有點貴", topic: "價格", kind: "complaint" },
      { responseId: "r1", quote: "希望會員有優惠", topic: "優惠與促銷", kind: "suggestion" },
      { responseId: "r2", quote: "如果有買一送一的優惠會更常來", topic: "優惠與促銷", kind: "suggestion" },
    ], [{ responseId: "r1", text: "一杯 150 元有點貴，希望會員有優惠。" }, { responseId: "r2", text: "如果有買一送一的優惠會更常來。" }]);
    expect(groups.map((g) => [g.kind, g.responseIds])).toEqual([["complaint", ["r1"]], ["suggestion", ["r1", "r2"]]]);
  });

  it("沒有回覆時接受空摘要", () => {
    expect(acceptSummary({ points: [] }, [])).toEqual([]);
  });
});

describe("把 AI 拆出的意見分組", () => {
  const sweet = "調味（甜度、鹹度、辣度）";
  const answers = [
    { responseId: "r1", text: "黑糖燕麥拿鐵太甜，燕麥奶的味道很好。" },
    { responseId: "r2", text: "糖漿可以少一點。" },
    { responseId: "r3", text: "店員很親切。" },
  ];
  const opinions: Opinion[] = [
    { responseId: "r1", quote: "黑糖燕麥拿鐵太甜", topic: sweet, kind: "complaint" },
    { responseId: "r1", quote: "燕麥奶的味道很好。", topic: "風味與品質", kind: "praise" },
    { responseId: "r2", quote: "糖漿可以少一點", topic: sweet, kind: "suggestion" },
    { responseId: "r3", quote: "店員很親切！", topic: "服務態度", kind: "praise" },
  ];

  it("同一議題合成一組；一則回覆的不滿意與稱讚分開；不同議題的稱讚不混在一起", () => {
    expect(groupOpinions(opinions, answers)).toEqual([
      { kind: "complaint", quotes: ["黑糖燕麥拿鐵太甜", "糖漿可以少一點"], responseIds: ["r1", "r2"] },
      { kind: "praise", quotes: ["燕麥奶的味道很好。"], responseIds: ["r1"] },
      { kind: "praise", quotes: ["店員很親切！"], responseIds: ["r3"] },
    ]);
  });

  it("找出不同意見抄了同一段原文的回覆；各抄各的、或同一議題重複時不算", () => {
    const whole = { responseId: "r1", quote: "黑糖燕麥拿鐵太甜，燕麥奶的味道很好。" };
    expect(overlappingOpinions([{ ...whole, topic: sweet, kind: "complaint" }, { ...whole, topic: "風味與品質", kind: "praise" }, opinions[2]])).toEqual(["r1"]);
    expect(overlappingOpinions([opinions[0], { ...whole, topic: "風味與品質", kind: "praise" }])).toEqual(["r1"]);
    expect(overlappingOpinions(opinions)).toEqual([]);
    expect(overlappingOpinions([opinions[0], { ...whole, topic: sweet, kind: "suggestion" }])).toEqual([]);
  });

  it("片段不在該則原文裡，或回覆不存在時不採用", () => {
    expect(groupOpinions([
      { responseId: "r2", quote: "店員很親切", topic: "服務態度", kind: "praise" },
      { responseId: "r9", quote: "糖漿可以少一點", topic: sweet, kind: "suggestion" },
      { responseId: "r3", quote: "。", topic: "其他", kind: "praise" },
    ], answers)).toEqual([]);
  });

  it("標題太長、沒寫或有原文沒有的數字時改用原文片段；只有一句時直接用原文", () => {
    const group = { kind: "complaint" as const, quotes: ["等了 10 分鐘。", "假日人很多"], responseIds: ["r1", "r2"] };
    expect(groupTitle(group, "排隊約 10 分鐘，假日人多。")).toBe("排隊約 10 分鐘，假日人多");
    for (const bad of [undefined, " ", "太長".repeat(40), "等了 30 分鐘"]) expect(groupTitle(group, bad)).toBe("等了 10 分鐘；假日人很多");
    expect(groupTitle({ ...group, quotes: ["有新品可以通知我。"] }, "希望透過通訊軟體通知")).toBe("有新品可以通知我");
    expect(groupTitle({ ...group, quotes: ["很".repeat(100)] })).toHaveLength(60);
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

it("每個重點各計一次引用，跨重點保留意見，回覆去重且不含未引用者", () => {
  const result = tallyOpinions([
    { title: "價格", kind: "complaint", responseIds: ["a", "a", "b"] },
    { title: "風味", kind: "complaint", responseIds: ["a"] },
    { title: "用餐時間", kind: "other", responseIds: ["b"] },
  ]);
  expect(result.responses).toBe(2);
  expect(result.total).toBe(4);
  expect(result.rows.map(r => r.percent)).toEqual([75, 0, 0, 25]);
});

it("比例依最大餘數分配，空資料不產生比例", () => {
  expect(distribution(["甲", "乙", "丙"].map(label => ({ label, count: 1 }))).rows.map(r => r.percent)).toEqual([34, 33, 33]);
  expect(tallyOpinions([])).toMatchObject({ total: 0, responses: 0, rows: [] });
});
