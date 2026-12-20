import { matchesInterests } from "../../shared/recommendation";

/**
 * 任務推薦的 AI：只負責排序可參與的任務（AGENTS.md R11、ADR 0006）。
 * 傳進來的任務都已由平台規則判定可以參與；輸出由呼叫端以 Zod 與 orderByRanking 檢查。
 */
export interface TaskRankingProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應為任務編號的清單（排在前面的優先推薦） */
  rank(input: {
    interests: { id: string; name: string }[];
    tasks: { id: string; name: string; categoryId: string; category: string }[];
  }): Promise<unknown>;
}

/** 模擬 AI：規則對照，類別符合興趣的任務排前面，其餘維持原順序。沒有呼叫真實模型。 */
export const ruleBasedTaskRanking: TaskRankingProvider = {
  name: "mock",
  simulated: true,
  async rank({ interests, tasks }) {
    const interestIds = interests.map((i) => i.id);
    const matched = tasks.filter((t) => matchesInterests(t.categoryId, interestIds));
    const others = tasks.filter((t) => !matchesInterests(t.categoryId, interestIds));
    return [...matched, ...others].map((t) => t.id);
  },
};
