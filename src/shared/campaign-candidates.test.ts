import { describe, expect, it } from "vitest";
import {
  candidateSources, copyStyleProblem, keywordsPromiseGiveaway, missingRequired, optionalGaps, reviewCandidates, type CandidateContext,
} from "./campaign-candidates";
import { campaignBriefSchema, aiCandidatesSchema } from "./schemas";

const brief = {
  brandId: "brand-cloudbean", keywords: "冬季新品、熱拿鐵", templateId: "survey", startDate: "2026-12-20", endDate: "2027-01-31", budget: 5000,
};
const giveaway = { name: "雲豆隨行杯", quantity: 100, pickup: "到適用門市領取" };

describe("活動需求（產生方案的輸入，#80）", () => {
  it("只填必填欄位就能產生；選填欄位有預設值，文案字數預設 200，自動發布預設關閉", () => {
    expect(campaignBriefSchema.parse(brief)).toMatchObject({
      audienceId: null, publishDate: null, constraints: "", reward: null, giveaway: null, copyLimit: 200, copyStyle: null, autoPublish: false,
    });
  });

  it("缺少必填欄位、數值或日期格式錯誤都拒絕", () => {
    for (const bad of [{ keywords: " " }, { brandId: "" }, { budget: 0 }, { budget: 1.5 }, { startDate: "明天" }, { endDate: "" }, { templateId: "" }, { reward: 0 }]) {
      expect(campaignBriefSchema.safeParse({ ...brief, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("文案字數只接受 50 到 200 的整數；風格只有正式、活潑、品牌專屬", () => {
    for (const copyLimit of [50, 120, 200]) expect(campaignBriefSchema.safeParse({ ...brief, copyLimit }).success).toBe(true);
    for (const copyLimit of [49, 201, 80.5]) expect(campaignBriefSchema.safeParse({ ...brief, copyLimit }).success).toBe(false);
    for (const copyStyle of ["formal", "lively", "brand"]) expect(campaignBriefSchema.safeParse({ ...brief, copyStyle }).success).toBe(true);
    expect(campaignBriefSchema.safeParse({ ...brief, copyStyle: "funny" }).success).toBe(false);
  });

  it("列出還沒填的必填欄位", () => {
    expect(missingRequired(brief)).toEqual([]);
    expect(missingRequired({ brandId: "", keywords: " ", templateId: "", startDate: null, endDate: null, budget: null }))
      .toEqual(["合作品牌", "關鍵字", "任務模板", "開始日", "結束日", "預算"]);
  });
});

describe("選填欄位留空時的告知", () => {
  it("分開列出由 AI 建議的欄位與沒有贈品；全部填了就不用問", () => {
    expect(optionalGaps({ reward: null, copyStyle: null, giveaway: null })).toEqual({ ai: ["會員回饋點數", "文案風格"], noGiveaway: true });
    expect(optionalGaps({ reward: 50, copyStyle: null, giveaway })).toEqual({ ai: ["文案風格"], noGiveaway: false });
    expect(optionalGaps({ reward: 50, copyStyle: "formal", giveaway })).toBeNull();
  });
});

describe("品牌專屬風格", () => {
  it("品牌沒填語氣時不能選，並說明原因", () => {
    expect(copyStyleProblem("brand", "")).toContain("沒有填寫品牌語氣");
    expect(copyStyleProblem("brand", "  ")).not.toBeNull();
    expect(copyStyleProblem("brand", "溫暖、口語")).toBeNull();
    expect(copyStyleProblem("formal", "")).toBeNull();
    expect(copyStyleProblem(null, "")).toBeNull();
  });
});

describe("方案檢查", () => {
  const context: CandidateContext = { copyLimit: 200, giveaway: null, reward: null, brandVoice: "", keywords: brief.keywords, knownText: "雲豆咖啡 品牌問卷 回答 2 題問卷。" };
  const candidate = (patch = {}) => ({ angle: "嚐鮮", name: "冬季新品搶先喝", copy: "完成問卷可獲得 50 點。", reward: 50, copyStyle: "lively" as const, ...patch });
  const codes = (list: ReturnType<typeof candidate>[], ctx: Partial<CandidateContext> = {}, kept: { angle: string; name: string; copy: string }[] = []) =>
    reviewCandidates(list, { ...context, ...ctx }, kept).map((p) => p.code);

  it("切入角度、標題與文案都不同才通過；換版本時也和保留的方案比較", () => {
    const b = candidate({ angle: "日常", name: "午後的熱拿鐵", copy: "填問卷拿 50 點。" });
    expect(codes([candidate(), b])).toEqual([]);
    for (const same of [{ angle: "嚐鮮" }, { name: "冬季新品 搶先喝！" }, { copy: "完成問卷可獲得50點" }]) {
      expect(codes([candidate(), { ...b, ...same }]), JSON.stringify(same)).toEqual(["not-distinct"]);
      expect(codes([{ ...b, ...same }], {}, [candidate()])).toEqual(["not-distinct"]);
    }
  });

  it("文案不能超過設定的字數", () => {
    expect(codes([candidate({ copy: "字".repeat(80) })], { copyLimit: 80 })).toEqual([]);
    expect(codes([candidate({ copy: "字".repeat(81) })], { copyLimit: 80 })).toEqual(["copy-too-long"]);
    expect(codes([candidate({ name: "字".repeat(61) })])).toEqual(["name-too-long"]);
  });

  it.each(["完成問卷就送隨行杯，再拿 50 點", "滿額贈品等你拿", "前 100 名加贈好禮", "現在買一送一", "即可免費領取咖啡", "免費送點心", "買咖啡送 50 點，再送保溫杯", "免費兌換 50 點的咖啡"])("沒填贈品時不能出現贈品：%s", (copy) => {
    expect(codes([candidate({ copy })])).toEqual(["giveaway-added"]);
    expect(codes([candidate({ angle: "滿額贈品" })])).toEqual(["giveaway-added"]);
  });

  it.each(["完成問卷送 50 點", "問卷送出後獲得 50 點", "把咖啡券送給好友一起喝", "聖誕禮物清單先想好，填問卷得 50 點",
    "買咖啡送 50 點。", "免費獲得 50 點。", "加贈 50 點", "消費滿額贈五十點", "免費送你 50 UU 點", "買咖啡送點數"])("不是贈品的說法不擋：%s", (copy) => {
    expect(codes([candidate({ copy })], { keywords: "聖誕禮物" })).toEqual([]);
  });

  it("填了贈品時，文案提到贈品就要照填寫的名稱與數量", () => {
    expect(codes([candidate({ copy: "完成問卷，另有雲豆隨行杯，共 100 份" })], { giveaway })).toEqual([]);
    expect(codes([candidate({ copy: "完成問卷可獲得 50 點" })], { giveaway })).toEqual([]);
    expect(codes([candidate({ copy: "完成問卷就送保溫杯" })], { giveaway })).toEqual(["giveaway-changed"]);
    expect(codes([candidate({ copy: "雲豆隨行杯限量 200 份" })], { giveaway })).toEqual(["giveaway-changed"]);
  });

  it.each([["買咖啡送點數", false], ["免費送點數", false], ["加贈 50 點", false], ["買一送一", true], ["加贈好禮", true], ["免費領取咖啡", true], ["免費送點心", true]])(
    "關鍵字「%s」是否要先填贈品資訊：%s", (keywords, expected) => expect(keywordsPromiseGiveaway(keywords)).toBe(expected));

  it("只有贈品的份數要相同，問卷等其他份數不算", () => {
    for (const copy of ["填寫 1 份問卷，獲得 50 點。", "送雲豆隨行杯，填 1 份問卷就有機會", "買 2 份早餐，另有雲豆隨行杯，共 100 份"]) {
      expect(codes([candidate({ copy })], { giveaway }), copy).toEqual([]);
    }
    for (const copy of ["雲豆隨行杯，限量 200 份", "送出 200 份雲豆隨行杯", "雲豆隨行杯等你拿。限量 200 份！", "填 1 份問卷，雲豆隨行杯共 1,000 份"]) {
      expect(codes([candidate({ copy })], { giveaway }), copy).toEqual(["giveaway-changed"]);
    }
  });

  it("填了回饋點數時 AI 不能改；文案寫的點數要和獎勵相同", () => {
    expect(codes([candidate()], { reward: 50 })).toEqual([]);
    expect(codes([candidate({ reward: 60, copy: "填問卷拿點數" })], { reward: 50 })).toEqual(["reward-changed"]);
    expect(codes([candidate({ copy: "完成問卷可獲得 80 點。" })])).toEqual(["copy-reward"]);
  });

  it("沒有品牌語氣時 AI 不能自己用品牌專屬", () => {
    expect(codes([candidate({ copyStyle: "brand" })])).toEqual(["style-not-allowed"]);
    expect(codes([candidate({ copyStyle: "brand" })], { brandVoice: "溫暖" })).toEqual([]);
  });

  it("AI 輸出只接受規定的欄位", () => {
    const full = { ...candidate(), storeIds: ["s1"], quota: 100, placement: null };
    expect(aiCandidatesSchema.safeParse({ candidates: [full] }).success).toBe(true);
    // 0 點、0 名額格式正確，由審核規則列為違規供修正，不當成 AI 失敗
    expect(aiCandidatesSchema.safeParse({ candidates: [{ ...full, reward: 0, quota: 0 }] }).success).toBe(true);
    for (const bad of [{ reward: -1 }, { quota: 1.5 }, { placement: "nowhere" }, { placement: "home-featured" }, { storeIds: [] }, { name: "" }, { giveaway }]) {
      expect(aiCandidatesSchema.safeParse({ candidates: [{ ...full, ...bad }] }).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("欄位來源", () => {
  const full = campaignBriefSchema.parse(brief);
  const origins = (patch: object, placement: "task-center-top" | null = null) =>
    Object.fromEntries(Object.entries(candidateSources({ ...full, ...patch }, { placement }, true)).map(([k, v]) => [k, v?.origin]));

  it("表單填的標示表單填寫，AI 補上的標示 AI 建議", () => {
    expect(origins({})).toEqual({
      brandId: "form", templateId: "form", startDate: "form", endDate: "form", budget: "form",
      reward: "ai", quota: "ai", storeIds: "ai", templateFields: "ai", copyStyle: "ai",
    });
    expect(origins({ reward: 50, copyStyle: "formal", giveaway, publishDate: "2026-12-19" }, "task-center-top")).toMatchObject({
      reward: "form", copyStyle: "form", giveaway: "form", publishDate: "form", placement: "ai",
    });
  });
});
