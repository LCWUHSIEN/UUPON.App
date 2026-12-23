/** 使用習慣只看最近這麼多筆紀錄，會員的喜好改變後推薦會跟著改變 */
export const HABIT_WINDOW = 20;

/** 一筆使用紀錄（完成任務、兌換或核銷）的品牌與類別 */
export interface HabitRecord {
  brandId: string;
  categoryId: string;
}

interface Candidate {
  id: string;
  startDate: string;
  brand: { id: string; categoryId: string; category: string };
}

/**
 * 任務推薦的排序規則（ADR 0016）。依序比較：
 * 1. 符合會員選的興趣 2. 最近紀錄中同類別的次數 3. 同品牌的次數 4. 原始順序。
 * 會員明確選的興趣優先於推測出來的習慣。records 由新到舊。reasons 是排在前面的原因，空的表示沒有特別理由。
 */
export function rankTasks<T extends Candidate>(tasks: T[], interestIds: string[], records: HabitRecord[]): (T & { matched: boolean; reasons: string[] })[] {
  const recent = records.slice(0, HABIT_WINDOW);
  return tasks
    .map((task) => {
      const { id: brandId, categoryId, category } = task.brand;
      const matched = interestIds.includes(categoryId);
      const inCategory = recent.filter((r) => r.categoryId === categoryId).length;
      const inBrand = recent.filter((r) => r.brandId === brandId).length;
      const reasons = [
        ...(matched ? [`符合你的興趣「${category}」`] : []),
        ...(inCategory > 0 ? [`你最近有 ${inCategory} 次「${category}」的紀錄`] : []),
      ];
      return { inCategory, inBrand, ranked: { ...task, matched, reasons } };
    })
    .sort((a, b) =>
      Number(b.ranked.matched) - Number(a.ranked.matched)
      || b.inCategory - a.inCategory
      || b.inBrand - a.inBrand
      || compareCandidates(a.ranked, b.ranked))
    .map(({ ranked }) => ranked);
}

/**
 * 可參與任務的原始順序：依活動開始日，同一天開始時依活動編號。
 * 用字碼比較編號，不用語系排序，每台電腦結果都一樣；也不受活動更新時間影響。
 */
export function compareCandidates(a: { id: string; startDate: string }, b: { id: string; startDate: string }): number {
  if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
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
  /** 是否符合會員選的興趣 */
  matched: boolean;
  /** 推薦原因，給會員看；空的表示沒有符合興趣或習慣 */
  reasons: string[];
}
