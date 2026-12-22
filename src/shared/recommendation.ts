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

/**
 * 可參與任務的原始順序：依活動開始日，同一天開始時依活動編號。
 * 用字碼比較編號，不用語系排序，每台電腦結果都一樣；也不受活動更新時間影響。
 */
export function compareCandidates(a: { id: string; startDate: string }, b: { id: string; startDate: string }): number {
  if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** 任務所屬品牌的類別在會員的興趣裡，才算符合興趣（以類別編號比對） */
export function matchesInterests(categoryId: string, interestIds: string[]): boolean {
  return interestIds.includes(categoryId);
}

/** 推薦給會員的任務：都是依平台規則判定可以參與的任務 */
export interface RecommendedTask {
  id: string;
  name: string;
  copy: string;
  brand: { id: string; name: string; categoryId: string; category: string };
  reward: number | null;
  eligibility: "eligible";
  /** 是不是問卷（依任務模板），會員端用來分到 U 問卷或活動 */
  isSurvey: boolean;
  /** 完成條件的簡述 */
  requirement: string;
  /** 是否符合會員的興趣 */
  matched: boolean;
}
