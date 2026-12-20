import type { SearchStatus } from "./search";

/** 一筆搜尋結果的身分：哪個優惠、在哪間門市、什麼狀態 */
export interface ResultKey {
  itemId: string;
  storeId: string;
  status: SearchStatus;
}

/** 每題事先標註的期望：可接受的結果（第一筆必須是其中之一），或「無合格結果」 */
export type Expectation = { kind: "answer"; acceptable: ResultKey[] } | { kind: "none" };

/** 一種搜尋方式對一題的實際回應 */
export type ModeOutcome =
  | { kind: "results"; results: ResultKey[] }
  /** AI 沒有認得任何條件 */
  | { kind: "not-understood" }
  /** AI 失敗（503） */
  | { kind: "ai-failed" };

export type Score = "pass" | "fail" | "not-understood" | "ai-failed";

export const scoreLabels: Record<Score, string> = {
  pass: "合格",
  fail: "不合格",
  "not-understood": "AI 無法理解",
  "ai-failed": "AI 失敗",
};

const sameKey = (a: ResultKey, b: ResultKey) => a.itemId === b.itemId && a.storeId === b.storeId && a.status === b.status;

/**
 * 計分：答案題看第一筆是否在可接受清單內；無解題要回傳空清單才算正確回報無可用結果。
 * AI 無法理解與 AI 失敗另外記錄，都不算合格。
 */
export function scoreOutcome(expectation: Expectation, outcome: ModeOutcome): Score {
  if (outcome.kind !== "results") return outcome.kind;
  if (expectation.kind === "none") return outcome.results.length === 0 ? "pass" : "fail";
  const [first] = outcome.results;
  return first && expectation.acceptable.some((key) => sameKey(key, first)) ? "pass" : "fail";
}

export interface ComparisonSummary {
  answer: { total: number; pass: number };
  none: { total: number; pass: number };
  notUnderstood: number;
  aiFailed: number;
}

export function summarize(rows: { expectation: Expectation; score: Score }[]): ComparisonSummary {
  const summary: ComparisonSummary = { answer: { total: 0, pass: 0 }, none: { total: 0, pass: 0 }, notUnderstood: 0, aiFailed: 0 };
  for (const { expectation, score } of rows) {
    const group = summary[expectation.kind];
    group.total += 1;
    if (score === "pass") group.pass += 1;
    if (score === "not-understood") summary.notUnderstood += 1;
    if (score === "ai-failed") summary.aiFailed += 1;
  }
  return summary;
}
