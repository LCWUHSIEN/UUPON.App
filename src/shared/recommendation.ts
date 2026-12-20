/**
 * 任務推薦：可參與與否由平台規則判定，AI 只負責排序候選任務（AGENTS.md R11）。
 * 回傳依 AI 順序排好的候選任務；AI 漏掉的依原順序補在後面。
 * AI 給了候選以外的任務或重複列出時回傳 null，呼叫端視為 AI 失敗。
 */
export function orderByRanking<T extends { id: string }>(candidates: T[], rankedIds: string[]): T[] | null {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  if (new Set(rankedIds).size !== rankedIds.length || rankedIds.some((id) => !byId.has(id))) return null;
  const ranked = rankedIds.map((id) => byId.get(id)!);
  const rest = candidates.filter((c) => !rankedIds.includes(c.id));
  return [...ranked, ...rest];
}

/** 推薦給會員的任務：都是依平台規則判定可以參與的任務 */
export interface RecommendedTask {
  id: string;
  name: string;
  copy: string;
  brand: { id: string; name: string; category: string };
  reward: number | null;
  eligibility: "eligible";
  /** 完成條件的簡述 */
  requirement: string;
  /** 是否符合會員的興趣 */
  matched: boolean;
}
