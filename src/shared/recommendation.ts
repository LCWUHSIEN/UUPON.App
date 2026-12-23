import type { Placement } from "./campaign";

/** 活動與 U 問卷的「為你推薦」各自最多列出這麼多個任務 */
export const RECOMMENDATION_LIMIT = 3;

/** 使用習慣只看最近這麼多筆紀錄，會員的喜好改變後推薦會跟著改變 */
export const HABIT_WINDOW = 20;

interface Candidate {
  id: string;
  startDate: string;
  placement: Placement | null;
  isSurvey: boolean;
  brand: { categoryId: string };
}

/** 隨機排列（Fisher–Yates）；random 回傳 0 以上、小於 1 的數，測試時可以固定 */
function shuffle<T>(list: T[], random: () => number): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 挑選「為你推薦」的任務（ADR 0016），問卷與其他任務各自挑選：
 * 1. 點鑽人員指定的（版位是「為你推薦」），依原始順序固定在最前面。
 * 2. 類別符合會員興趣或使用習慣的，隨機。
 * 3. 還不滿 RECOMMENDATION_LIMIT 個時，用其他任務隨機補上。
 * preferredCategoryIds 是會員的興趣，加上最近使用紀錄的類別。
 */
export function pickRecommendations<T extends Candidate>(tasks: T[], preferredCategoryIds: string[], random: () => number = Math.random): T[] {
  const pick = (candidates: T[]) => {
    const assigned = candidates.filter((t) => t.placement === "recommended").sort(compareCandidates);
    const others = shuffle(candidates.filter((t) => t.placement !== "recommended"), random);
    const preferred = (t: T) => preferredCategoryIds.includes(t.brand.categoryId);
    return [...assigned, ...others.filter(preferred), ...others.filter((t) => !preferred(t))].slice(0, RECOMMENDATION_LIMIT);
  };
  return [...pick(tasks.filter((t) => t.isSurvey)), ...pick(tasks.filter((t) => !t.isSurvey))];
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
}
