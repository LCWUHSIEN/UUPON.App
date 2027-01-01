/**
 * 折抵搜尋的 AI：只負責把會員的問句轉成搜尋條件（AGENTS.md R11）。
 * 資格一律由 src/shared/search.ts 的規則判定。輸出由呼叫端以 Zod 驗證，格式不符視為 AI 失敗。
 * 換成真實模型時，實作同一個介面即可，規則、畫面與資料庫都不用改。
 */
export interface SearchIntentProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面與報告必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應符合 SearchIntent（src/shared/search.ts）；呼叫端以 searchIntentSchema 檢查 */
  parse(question: string, context: { categories: string[] }): Promise<unknown>;
}

/** 規則對照的詞彙表：問句中出現左邊的詞，就理解為右邊的類別 */
export const categoryVocabulary: Record<string, string[]> = {
  咖啡: ["咖啡", "coffee", "咖啡店", "咖啡廳"],
  烘焙甜點: ["麵包", "烘焙", "甜點", "蛋糕", "吐司"],
  飲料: ["飲料", "手搖", "奶茶", "果汁"],
  餐飲: ["餐廳", "吃飯", "午餐", "晚餐", "便當"],
  美妝: ["美妝", "保養品", "化妝品"],
  汽車: ["汽車", "洗車"],
  生活零售: ["日用品", "生活用品", "雜貨"],
};

/** 規則對照的詞彙表：問句中出現這些商品名稱，就轉成關鍵字 */
const keywordVocabulary = ["拿鐵", "燕麥", "咖啡豆", "單品豆", "酸種"];

/** 模擬 AI：以規則對照理解問句，沒有呼叫真實模型。 */
export const ruleBasedSearchIntent: SearchIntentProvider = {
  name: "mock",
  simulated: true,
  async parse(question, { categories }) {
    const text = question.toLowerCase();
    const category = Object.entries(categoryVocabulary)
      .find(([name, words]) => categories.includes(name) && words.some((w) => text.includes(w)))?.[0] ?? null;
    const keywords = keywordVocabulary.filter((w) => text.includes(w));
    return { category, keywords };
  },
};
