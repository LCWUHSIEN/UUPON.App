import type { SearchStatus } from "./search";

/** 一筆搜尋結果的身分：哪個優惠、在哪間門市、什麼狀態 */
export interface ResultKey {
  itemId: string;
  storeId: string;
  status: SearchStatus;
}

/** 實際回傳的一筆結果：身分加上還差的點數 */
export interface ScoredResult extends ResultKey {
  pointsShort: number;
}

/**
 * 會員現在就能採取行動的結果：「現在可用」，或「需先兌券」而且點數足夠。
 * 標註與計分都依這條規則：可接受的結果只能是這兩種，無解題則是沒有任何這種結果。
 */
export function isActionable(result: ScoredResult): boolean {
  return result.status === "now-available" || (result.status === "needs-ticket" && result.pointsShort === 0);
}

/** 每題事先標註的期望：可接受的結果（第一筆必須是其中之一），或「無合格結果」 */
export type Expectation = { kind: "answer"; acceptable: ResultKey[] } | { kind: "none" };

/** 一種搜尋方式對一題的實際回應 */
export type ModeOutcome =
  | { kind: "results"; results: ScoredResult[] }
  /** AI 沒有認得任何條件 */
  | { kind: "not-understood" }
  /** AI 失敗（503） */
  | { kind: "ai-failed" };

export type Score = "pass" | "fail" | "not-understood" | "ai-failed";

const sameKey = (a: ResultKey, b: ResultKey) => a.itemId === b.itemId && a.storeId === b.storeId && a.status === b.status;

/**
 * 計分：答案題的第一筆必須能採取行動、且在可接受清單內；無解題要沒有任何能採取行動的結果，
 * 才算正確回報無可用結果。AI 無法理解與 AI 失敗另外記錄，都不算合格。
 */
export function scoreOutcome(expectation: Expectation, outcome: ModeOutcome): Score {
  if (outcome.kind !== "results") return outcome.kind;
  if (expectation.kind === "none") return outcome.results.some(isActionable) ? "fail" : "pass";
  const [first] = outcome.results;
  return first && isActionable(first) && expectation.acceptable.some((key) => sameKey(key, first)) ? "pass" : "fail";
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
