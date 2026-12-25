import { describe, expect, it } from "vitest";
import { completeProposal, fieldsToReview, quoteStates, suggestPeriod, type AiPlannedCampaign } from "./campaign-plan";

const today = "2026-12-25";
const text = "雲豆咖啡 冬季問卷\n期間：2027/1/5～1/18\n預算 5,000 點，每人 50 點";
const evidence = (field: string, origin: string, quote: string | null, reason: string | null = null) => ({ field, origin, quote, reason });
const planned = {
  name: "冬季問卷", copy: "完成問卷可獲得 50 點", brandId: "b1", storeIds: ["s1"], templateId: "survey",
  templateFields: [{ key: "questions", values: ["喜歡熱飲嗎？"] }],
  publishDate: null, startDate: "2027-01-05", endDate: "2027-01-18", reward: 50, quota: null, budget: 5000, placement: null,
  evidence: [
    evidence("startDate", "document", "2027/1/5～1/18"), evidence("endDate", "document", "2027/1/5～1/18"),
    evidence("budget", "document", "預算 5,000 點"), evidence("reward", "document", "每人 50 點"),
  ],
} as AiPlannedCampaign;
const ctx = {
  today, note: "", documentText: text, unreadable: false, busy: [],
  brands: [{ id: "b1", name: "雲豆咖啡", storeIds: ["s1", "s2"] }, { id: "b2", name: "其他", storeIds: ["s9"] }],
};
const complete = (patch: Partial<AiPlannedCampaign> = {}, context: Partial<typeof ctx> = {}) => completeProposal({ ...planned, ...patch }, { ...ctx, ...context });
const withEvidence = (...changed: ReturnType<typeof evidence>[]) =>
  [...planned.evidence.filter((e) => !changed.some((c) => c.field === e.field)), ...changed] as AiPlannedCampaign["evidence"];

describe("引用的原文要真的寫著這個值", () => {
  it("日期要有相同的月與日；數字忽略千分位與全形", () => {
    expect(quoteStates("startDate", "2027-01-05", "1/5 開始", today)).toBe(true);
    expect(quoteStates("startDate", "2027-01-05", "民國116年1月5日", today)).toBe(true);
    expect(quoteStates("startDate", "2027-01-05", "一月中", today)).toBe(false);
    expect(quoteStates("budget", 5000, "預算５，０００點", today)).toBe(true);
    expect(quoteStates("budget", 5000, "預算 500 點", today)).toBe(false);
  });
  it("沒寫年份時，只接受一年內的日期；寫了不同年份就不接受", () => {
    expect(quoteStates("startDate", "2028-01-05", "1/5 開始", today)).toBe(false);
    expect(quoteStates("startDate", "2028-01-05", "2028/1/5", today)).toBe(true);
    expect(quoteStates("startDate", "2027-01-05", "2026/1/5", today)).toBe(false);
  });
});

describe("補齊 AI 的提案", () => {
  it("文件寫明的欄位照文件；名額由預算與獎勵計算；不需要人工確認", () => {
    const { draft, sources } = complete();
    expect(draft).toMatchObject({ startDate: "2027-01-05", endDate: "2027-01-18", budget: 5000, reward: 50, quota: 100, templateFields: { questions: ["喜歡熱飲嗎？"], openQuestions: [] } });
    expect(sources.quota).toMatchObject({ origin: "ai" });
    expect(sources.startDate).toEqual({ origin: "document", quote: "2027/1/5～1/18", reason: null });
    expect(fieldsToReview(draft, sources)).toEqual([]);
  });
  it("引用的原文不在檔案裡，或值對不上，改標為 AI 建議並需要確認", () => {
    const fake = complete({ evidence: withEvidence(evidence("budget", "document", "總預算 5000 點")) });
    expect(fake.sources.budget?.origin).toBe("ai");
    expect(fieldsToReview(fake.draft, fake.sources)).toEqual(["預算"]);
    const mismatch = complete({ reward: 60 });
    expect(fieldsToReview(mismatch.draft, mismatch.sources)).toEqual(["獎勵點數"]);
  });
  it("圖片與 PDF 沒有文字可以比對，只檢查引用內容與值一致", () => {
    const image = complete({}, { documentText: "", unreadable: true });
    expect(fieldsToReview(image.draft, image.sources)).toEqual([]);
    const wrong = complete({ budget: 9000 }, { documentText: "", unreadable: true });
    expect(fieldsToReview(wrong.draft, wrong.sources)).toEqual(["預算"]);
  });
  it("補充說明的引用要在補充說明裡", () => {
    const note = evidence("startDate", "note", "延到 1/12 開始");
    const patch = { startDate: "2027-01-12", evidence: withEvidence(note) };
    expect(complete(patch, { note: "冬季問卷延到 1/12 開始" }).sources.startDate?.origin).toBe("note");
    expect(complete(patch).sources.startDate?.origin).toBe("ai");
  });
  it("沒有提到預算時留空，不採用 AI 猜的數字", () => {
    const { draft, sources } = complete({ evidence: withEvidence(evidence("budget", "ai", null, "常見金額")) });
    expect(draft).toMatchObject({ budget: null, quota: null });
    expect(sources.budget?.origin).toBe("missing");
    expect(fieldsToReview(draft, sources)).toEqual(["預算"]);
  });
  it("沒有獎勵時用模板的建議獎勵，並標為 AI 建議", () => {
    const { draft, sources } = complete({ reward: null });
    expect(draft.reward).toBe(50);
    expect(sources.reward?.origin).toBe("ai");
  });
  it("AI 建議的發布日也要確認", () => {
    const { draft, sources } = complete({ publishDate: "2027-01-01", evidence: withEvidence(evidence("publishDate", "ai", null, "提前預告")) });
    expect(fieldsToReview(draft, sources)).toEqual(["發布日"]);
  });
  it("不存在的品牌留空；不屬於品牌的門市不採用", () => {
    const { draft, sources } = complete({ brandId: "nope" });
    expect(draft).toMatchObject({ brandId: null, storeIds: [] });
    expect(sources.brandId?.origin).toBe("missing");
    expect(complete({ storeIds: ["s2", "s9", "s2"] }).draft.storeIds).toEqual(["s2"]);
  });
  it("模板專屬欄位依欄位種類轉換，看不懂的用模板預設值", () => {
    const { draft } = complete({ templateId: "off-peak", templateFields: [
      { key: "minSpend", values: ["1,200"] }, { key: "days", values: ["1", "3", "9"] }, { key: "from", values: ["25:00"] }, { key: "extra", values: ["x"] },
    ] });
    expect(draft.templateFields).toMatchObject({ minSpend: 1200, days: [1, 3], from: "14:00" });
    expect(draft.templateFields).not.toHaveProperty("extra");
  });
  it("完全沒寫日期時由規則安排，避開同品牌的活動，並需要確認", () => {
    const { draft, sources } = complete({ startDate: null, endDate: null, evidence: [] }, { busy: [{ brandId: "b1", name: "既有活動", startDate: "2026-12-20", endDate: "2027-01-03" }] as never });
    expect(draft).toMatchObject({ startDate: "2027-01-04", endDate: "2027-01-17" });
    expect(sources.startDate).toMatchObject({ origin: "ai" });
    expect(fieldsToReview(draft, sources)).toContain("開始日");
  });
  it("結束日可以寫成天數；天數不符就要確認", () => {
    const cite = (quote: string) => complete({ evidence: withEvidence(evidence("endDate", "document", quote)) }, { documentText: `${text} 為期兩週 為期 10 天` });
    expect(cite("為期兩週").sources.endDate?.origin).toBe("document");
    expect(cite("為期 10 天").sources.endDate?.origin).toBe("ai");
  });
  it("只寫開始日時，結束日由規則補上", () => {
    expect(complete({ endDate: null }).draft).toMatchObject({ startDate: "2027-01-05", endDate: "2027-01-18" });
  });
});

describe("沒有寫日期時的安排", () => {
  const busy = (name: string, startDate: string, endDate: string) => ({ brandId: "b1", name, startDate, endDate });
  it("最快三天後開始；依序往後找空檔", () => {
    expect(suggestPeriod(today, 14, [])).toMatchObject({ startDate: "2026-12-28", endDate: "2027-01-10", clash: null });
    expect(suggestPeriod(today, 7, [busy("B", "2027-01-05", "2027-01-09"), busy("A", "2026-12-20", "2027-01-01")]))
      .toMatchObject({ startDate: "2027-01-10", endDate: "2027-01-16", clash: null });
  });
  it("30 天內沒有空檔時照最快的日期排，並說出重疊的活動", () => {
    expect(suggestPeriod(today, 14, [busy("長期活動", "2026-12-01", "2027-06-30")])).toMatchObject({ startDate: "2026-12-28", clash: "長期活動" });
  });
});
