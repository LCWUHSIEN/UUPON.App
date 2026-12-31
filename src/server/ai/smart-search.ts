import type { SearchCondition } from "../../shared/smart-search";
import { asksToCalculate } from "../../shared/smart-search";
import { categoryVocabulary } from "./search-intent";

/**
 * 智慧搜尋的 AI：只把會員的一句話轉成條件（AGENTS.md R11）。
 * 結果由平台依條件查詢，資格與點數由規則判定。輸出由呼叫端以 Zod 驗證，格式不符視為 AI 失敗。
 */
export interface SmartSearchProvider {
  name: string;
  /** 是否為模擬 AI；為 true 時畫面必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應符合 SearchCondition。names 是會員看得到的任務與商品名稱，幫助 AI 選出平台真的有的關鍵字 */
  parse(question: string, context: { categories: string[]; brands: string[]; names: string[] }): Promise<unknown>;
}

const itemWords = ["拿鐵", "咖啡豆", "奶茶", "青茶", "便當", "滷肉飯", "味噌湯", "麵包", "隨行杯", "購物袋", "餐具", "筆記本"];

/** 模擬 AI：以規則對照理解問句，沒有呼叫真實模型。 */
export const ruleBasedSmartSearch: SmartSearchProvider = {
  name: "mock",
  simulated: true,
  async parse(question, { categories, brands }): Promise<SearchCondition> {
    const text = question.normalize("NFKC").toLowerCase();
    const keywords = itemWords.filter((w) => text.includes(w));
    const needsCalculation = asksToCalculate(question);
    const [, points, bound] = /(\d+)\s*點\s*(以上|以內|以下)?/.exec(text) ?? [];
    const limit = points && !needsCalculation ? Number(points) : null;
    const isSurvey = text.includes("問卷") ? true : null;
    return {
      kinds: isSurvey || text.includes("任務") || text.includes("活動") ? ["task"] : /商品|換/.test(text) ? ["product"] : text.includes("品牌") ? ["brand"] : [],
      isSurvey, keywords, needsCalculation,
      brand: brands.find((b) => text.includes(b.toLowerCase())) ?? null,
      category: keywords.length > 0 ? null
        : Object.entries(categoryVocabulary).find(([name, words]) => categories.includes(name) && [name, ...words].some((w) => text.includes(w)))?.[0] ?? null,
      minPoints: bound === "以內" || bound === "以下" ? null : limit,
      maxPoints: bound === "以上" ? null : limit,
    };
  },
};
