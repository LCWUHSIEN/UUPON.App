/** 活動與 U 問卷的「為你推薦」各自最多列出這麼多個任務 */
export const RECOMMENDATION_LIMIT = 3;

/** 使用習慣只看最近這麼多筆紀錄，會員的喜好改變後推薦會跟著改變 */
export const HABIT_WINDOW = 20;

interface Candidate {
  id: string;
  isSurvey: boolean;
  reward: number | null;
  brand: { categoryId: string };
}

/**
 * 挑選「為你推薦」的任務（ADR 0030），問卷與其他任務各自挑選：
 * 1. 類別符合會員興趣或使用習慣的。
 * 2. 還不滿 RECOMMENDATION_LIMIT 個時，用其他任務補上。
 * 兩段都是點數高的在前，同點數維持原本順序，所以重新載入時內容不變。
 * preferredCategoryIds 是會員的興趣，加上最近使用紀錄的類別。
 */
export function pickRecommendations<T extends Candidate>(tasks: T[], preferredCategoryIds: string[]): T[] {
  const pick = (candidates: T[]) => {
    const sorted = [...candidates].sort((a, b) => (b.reward ?? 0) - (a.reward ?? 0));
    const preferred = (t: T) => preferredCategoryIds.includes(t.brand.categoryId);
    return [...sorted.filter(preferred), ...sorted.filter((t) => !preferred(t))].slice(0, RECOMMENDATION_LIMIT);
  };
  return [...pick(tasks.filter((t) => t.isSurvey)), ...pick(tasks.filter((t) => !t.isSurvey))];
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
}

export interface Recommendations {
  tasks: RecommendedTask[];
  /** 會員有興趣或使用習慣時是 true，相符的類別會排在前面 */
  personalized: boolean;
}
