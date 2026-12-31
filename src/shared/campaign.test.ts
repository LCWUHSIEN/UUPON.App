import { describe, expect, it } from "vitest";
import { COPY_MAX, copyLength, reviewCampaign, type CampaignDraft } from "./campaign";

const brandStores = { "brand-coffee": ["store-a", "store-b"] };

function surveyCampaign(overrides: Partial<CampaignDraft> = {}): CampaignDraft {
  return {
    name: "秋季新品問卷",
    brandId: "brand-coffee",
    storeIds: ["store-a"],
    templateId: "survey",
    templateFields: { questions: ["你想試喝本季新品嗎？"] },
    copy: "填問卷送 50 點",
    publishDate: null,
    startDate: "2027-01-01",
    endDate: "2027-01-31",
    reward: 50,
    quota: 100,
    budget: 5000,
    placement: "task-center-top",
    giveaway: null,
    ...overrides,
  };
}

const ctx = { today: "2026-12-20", brandStores };
const codes = (d: CampaignDraft) => reviewCampaign(d, ctx).map((v) => v.code);

describe("審核規則", () => {
  it("完整且合理的品牌問卷活動通過審核規則", () => {
    expect(reviewCampaign(surveyCampaign(), ctx)).toEqual([]);
  });

  it("獎勵 50 點 × 名額 100 超過預算 4999 點時不能通過", () => {
    expect(codes(surveyCampaign({ budget: 4999 }))).toContain("over-budget");
  });

  it("獎勵 × 名額剛好等於預算時可以通過", () => {
    expect(codes(surveyCampaign({ budget: 5000 }))).not.toContain("over-budget");
  });

  describe("活動文案字數", () => {
    it("剛好 200 字可以通過，201 字不能通過，並說明目前字數", () => {
      expect(codes(surveyCampaign({ copy: "字".repeat(COPY_MAX) }))).toEqual([]);
      expect(reviewCampaign(surveyCampaign({ copy: "字".repeat(201) }), ctx)).toEqual([
        { code: "copy-too-long", message: "活動文案最多 200 字，目前 201 字" },
      ]);
    });

    it("前後空白不計入，一個表情符號算一個字", () => {
      expect(copyLength("  買一送一🎁\n")).toBe(5);
    });
  });

  describe("贈品資訊", () => {
    const giveaway = { name: "隨行杯", quantity: 100, pickup: "到店出示完成畫面領取" };

    it("整組選填：沒有贈品或三項都填齊都可以通過", () => {
      expect(codes(surveyCampaign({ giveaway: null }))).toEqual([]);
      expect(codes(surveyCampaign({ giveaway }))).toEqual([]);
    });

    it.each([
      [{ quantity: null }, "贈品資訊要填齊，還缺少：數量"],
      [{ name: " ", pickup: "" }, "贈品資訊要填齊，還缺少：贈品名稱、領取方式"],
    ])("只填一部分時不能通過，並列出缺少的項目 %j", (patch, message) => {
      expect(reviewCampaign(surveyCampaign({ giveaway: { ...giveaway, ...patch } }), ctx)).toEqual([{ code: "giveaway-incomplete", message }]);
    });

    it("數量必須是正整數", () => {
      for (const quantity of [0, -1, 1.5]) {
        expect(codes(surveyCampaign({ giveaway: { ...giveaway, quantity } }))).toEqual(["giveaway-quantity"]);
      }
    });

    it("贈品數量不影響預算檢查", () => {
      expect(codes(surveyCampaign({ budget: 5000, giveaway: { ...giveaway, quantity: 999999 } }))).toEqual([]);
    });
  });

  describe("活動期間", () => {
    it("開始日與結束日同一天是一日活動，可以通過", () => {
      expect(codes(surveyCampaign({ startDate: "2027-01-10", endDate: "2027-01-10" }))).toEqual([]);
    });

    it("發布日可以早於或等於開始日，不能晚於開始日", () => {
      expect(codes(surveyCampaign({ publishDate: "2026-12-28" }))).toEqual([]);
      expect(codes(surveyCampaign({ publishDate: "2027-01-01" }))).toEqual([]);
      expect(codes(surveyCampaign({ publishDate: "2027-01-02" }))).toEqual(["publish-after-start"]);
    });

    it("開始日晚於結束日時不能通過", () => {
      expect(codes(surveyCampaign({ startDate: "2027-02-01", endDate: "2027-01-10" }))).toContain("period-order");
    });

    it("結束日早於展示時間時不能通過", () => {
      expect(codes(surveyCampaign({ startDate: "2026-12-01", endDate: "2026-12-19" }))).toContain("period-ended");
    });

    it("結束日就是展示時間當天時可以通過", () => {
      expect(codes(surveyCampaign({ startDate: "2026-12-01", endDate: "2026-12-20" }))).not.toContain("period-ended");
    });

    it("品牌問卷 1/1–3/31 共 90 天可以通過，1/1–4/1 共 91 天超過長度上限", () => {
      expect(codes(surveyCampaign({ endDate: "2027-03-31" }))).not.toContain("period-too-long");
      expect(codes(surveyCampaign({ endDate: "2027-04-01" }))).toContain("period-too-long");
    });
  });

  describe("必要欄位", () => {
    it.each([
      ["活動名稱", { name: "" }],
      ["活動文案", { copy: "  " }],
      ["品牌", { brandId: null }],
      ["任務模板", { templateId: null }],
      ["開始日", { startDate: null }],
      ["結束日", { endDate: null }],
      ["獎勵點數", { reward: null }],
      ["名額", { quota: null }],
      ["預算", { budget: null }],
    ] as const)("缺少%s時不能通過", (_label, overrides) => {
      expect(codes(surveyCampaign(overrides))).toContain("missing-field");
    });

    it("版位是選填，不指定也能通過", () => {
      expect(codes(surveyCampaign({ placement: null }))).toEqual([]);
    });

    it("沒有選任何適用門市時不能通過", () => {
      expect(codes(surveyCampaign({ storeIds: [] }))).toContain("no-store");
    });

    it("適用門市不屬於活動品牌時不能通過", () => {
      expect(codes(surveyCampaign({ storeIds: ["store-a", "store-of-other-brand"] }))).toContain("store-not-in-brand");
    });

    it("名額為 0 時不能通過", () => {
      expect(codes(surveyCampaign({ quota: 0 }))).toContain("invalid-number");
    });

    it("不存在的任務模板不能通過", () => {
      expect(codes(surveyCampaign({ templateId: "lottery" }))).toContain("unknown-template");
    });
  });

  describe("任務模板限制", () => {
    it("品牌問卷獎勵 200 點可以通過，201 點違反模板", () => {
      expect(codes(surveyCampaign({ reward: 200, budget: 20000 }))).not.toContain("template-violation");
      expect(codes(surveyCampaign({ reward: 201, budget: 20100 }))).toContain("template-violation");
    });

    it("品牌問卷獎勵 0 點違反模板", () => {
      expect(codes(surveyCampaign({ reward: 0 }))).toContain("template-violation");
    });

    it("品牌問卷沒有題目違反模板", () => {
      expect(codes(surveyCampaign({ templateFields: { questions: [] } }))).toContain("template-violation");
    });

    it("品牌問卷 10 題可以通過，11 題違反模板", () => {
      const q = (n: number) => Array.from({ length: n }, (_, i) => `第 ${i + 1} 題`);
      expect(codes(surveyCampaign({ templateFields: { questions: q(10) } }))).not.toContain("template-violation");
      expect(codes(surveyCampaign({ templateFields: { questions: q(11) } }))).toContain("template-violation");
    });

    it("品牌問卷的空白題目不算題目", () => {
      expect(codes(surveyCampaign({ templateFields: { questions: ["  "] } }))).toContain("template-violation");
    });

    const purchase = (overrides: Partial<CampaignDraft> = {}) =>
      surveyCampaign({ templateId: "purchase", templateFields: { minSpend: 150 }, ...overrides });

    it("指定消費最低消費 150 元、獎勵 500 點可以通過", () => {
      expect(codes(purchase({ reward: 500, budget: 50000 }))).toEqual([]);
    });

    it("指定消費獎勵 501 點違反模板", () => {
      expect(codes(purchase({ reward: 501, budget: 50100 }))).toContain("template-violation");
    });

    it("指定消費沒有最低消費金額或金額為 0 違反模板", () => {
      expect(codes(purchase({ templateFields: {} }))).toContain("template-violation");
      expect(codes(purchase({ templateFields: { minSpend: 0 } }))).toContain("template-violation");
    });

    const offPeak = (fields: Record<string, unknown> = {}, overrides: Partial<CampaignDraft> = {}) => surveyCampaign({
      templateId: "off-peak", templateFields: { minSpend: 100, days: [1, 2, 3, 4, 5], from: "14:00", to: "17:00", ...fields }, ...overrides,
    });

    it("離峰消費要有星期與時段，結束時間要晚於開始時間", () => {
      expect(codes(offPeak())).toEqual([]);
      for (const bad of [{ days: [] }, { days: [7] }, { from: "" }, { to: "14:00" }, { minSpend: 0 }]) {
        expect(codes(offPeak(bad))).toContain("template-violation");
      }
    });

    it("離峰消費的活動期間沒有任何指定的星期時不能通過", () => {
      // 2027-01-09 是星期六
      expect(codes(offPeak({}, { startDate: "2027-01-09", endDate: "2027-01-10" }))).toEqual(["template-violation"]);
      expect(codes(offPeak({}, { startDate: "2027-01-09", endDate: "2027-01-11" }))).toEqual([]);
    });

    it("好久不見的天數須為 7–365", () => {
      const winBack = (inactiveDays: unknown) => surveyCampaign({ templateId: "win-back", templateFields: { minSpend: 100, inactiveDays } });
      expect(codes(winBack(30))).toEqual([]);
      for (const bad of [6, 366, null, 7.5]) expect(codes(winBack(bad))).toContain("template-violation");
    });

    it("用券回饋與好友同享不需要專屬欄位，獎勵最多 50 點", () => {
      for (const templateId of ["ticket-use", "gift-share"]) {
        expect(codes(surveyCampaign({ templateId, templateFields: {} }))).toEqual([]);
        expect(codes(surveyCampaign({ templateId, templateFields: {}, reward: 51, budget: 5100 }))).toEqual(["template-violation"]);
      }
    });
  });
});
