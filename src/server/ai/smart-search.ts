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

/** 問句裡指定的點數範圍；會員說自己有幾點、要留幾點，或說幾點鐘時不算 */
function pointsRange(text: string, needsCalculation: boolean): Pick<SearchCondition, "minPoints" | "maxPoints"> {
  for (const match of text.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*點(?!鐘|半)\s*(以上|以內|以下)?/g)) {
    const before = text.slice(0, match.index);
    if (/(我(?:現在|目前|手上|只)*有(?:大約|約)?|[留剩]下?|早上|上午|中午|下午|晚上|凌晨)\s*$/.test(before)) continue;
    const points = Number(match[1].replaceAll(",", ""));
    const [, prefix] = /(至少|最少|不低於|超過|大於|最多|不超過|低於|少於|小於)\s*$/.exec(before) ?? [];
    if (match[2] === "以上" || ["至少", "最少", "不低於"].includes(prefix)) return { minPoints: points, maxPoints: null };
    if (match[2] || ["最多", "不超過"].includes(prefix)) return { minPoints: null, maxPoints: points };
    if (["超過", "大於"].includes(prefix)) return { minPoints: points + 1, maxPoints: null };
    if (prefix) return { minPoints: null, maxPoints: Math.max(points - 1, 0) };
    if (!needsCalculation) return { minPoints: points, maxPoints: points };
  }
  return { minPoints: null, maxPoints: null };
}

/** 模擬 AI：以規則對照理解問句，沒有呼叫真實模型。 */
export const ruleBasedSmartSearch: SmartSearchProvider = {
  name: "mock",
  simulated: true,
  async parse(question, { categories, brands }): Promise<SearchCondition> {
    const text = question.normalize("NFKC").toLowerCase();
    const keywords = itemWords.filter((w) => text.includes(w));
    const needsCalculation = asksToCalculate(question);
    const isSurvey = !text.includes("問卷") ? null : !/(不是|不要|不想|除了|非).{0,3}問卷|問卷(以外|之外)/.test(text);
    return {
      kinds: isSurvey !== null || /任務|活動/.test(text) ? ["task"] : /商品|東西|換.{0,2}什麼|什麼.{0,6}換/.test(text) ? ["product"] : text.includes("品牌") ? ["brand"] : [],
      isSurvey, keywords, needsCalculation,
      brand: brands.find((b) => text.includes(b.toLowerCase())) ?? null,
      category: keywords.length > 0 ? null
        : Object.entries(categoryVocabulary).find(([name, words]) => categories.includes(name) && [name, ...words].some((w) => text.includes(w)))?.[0] ?? null,
      ...pointsRange(text, needsCalculation),
    };
  },
};
