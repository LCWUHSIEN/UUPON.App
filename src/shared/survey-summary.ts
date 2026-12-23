import type { SurveyQuestion } from "./templates";

/** 意見性質，依點鑽人員處理的優先順序排列 */
export const opinionKinds = ["complaint", "suggestion", "praise"] as const;
export type OpinionKind = (typeof opinionKinds)[number];
export const opinionKindLabels: Record<OpinionKind, string> = { complaint: "不滿意", suggestion: "建議", praise: "稱讚" };

/** 問卷摘要的一項重點：每項都要引用同一活動的回覆，讓點鑽人員回查原文 */
export interface SummaryPoint {
  title: string;
  kind: OpinionKind;
  responseIds: string[];
}

/** 一則去識別化的回覆：只有回覆編號、題目與答案，不含會員、驗證編號與時間 */
export interface SurveyResponseView {
  id: string;
  /** 依回覆順序的流水號，畫面上用來稱呼回覆 */
  number: number;
  answers: { question: string; answer: string }[];
}

export interface ChoiceTally {
  question: string;
  counts: { label: string; count: number }[];
}

export interface SurveyResponses {
  campaignName: string;
  total: number;
  pageSize: number;
  responses: SurveyResponseView[];
}

export interface SurveySummary {
  ai: { provider: string; simulated: boolean };
  responseCount: number;
  choices: ChoiceTally[];
  points: SummaryPoint[];
  /** 有填文字、但沒有被任何重點引用的回覆編號，讓點鑽人員檢查有沒有遺漏 */
  uncited: string[];
  /** 重點引用與未歸入重點的原文，每一項最多 EVIDENCE_PER_POINT 則 */
  evidence: SurveyResponseView[];
}

export const RESPONSE_PAGE_SIZE = 10;
export const EVIDENCE_PER_POINT = 10;

export const MASKED = "[已遮蔽]";
const email = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
// 半形與全形數字；分隔可以是空白、-、.、括號（含全形），開頭可以是區碼的左括號
const digitRun = /[(（]?[0-9０-９][0-9０-９\s().\-（）]*[0-9０-９]/g;
const digit = /[0-9０-９]/g;
/** 這麼多位數以上的數字串視為電話或證號 */
const MIN_ID_DIGITS = 8;

/** 遮蔽原文中像電話、Email 的內容。會員已被提醒不要填個資，這是第二道防線。 */
export function maskPersonalData(text: string): string {
  return text
    .replace(email, MASKED)
    .replace(digitRun, (run) => ((run.match(digit)?.length ?? 0) >= MIN_ID_DIGITS ? MASKED : run));
}

/**
 * 覆核 AI 的摘要：每項重點至少引用一則回覆，而且只能引用這個活動的回覆。
 * 有任何一項不符合就視為摘要失敗（回傳 null），畫面改為只顯示原文。
 * 重點依提到的回覆數由多到少排列，不採用 AI 給的順序。
 */
export function acceptSummary(output: { points: SummaryPoint[] }, responseIds: string[]): SummaryPoint[] | null {
  const known = new Set(responseIds);
  const points: SummaryPoint[] = [];
  for (const { title, kind, responseIds: cited } of output.points) {
    const unique = [...new Set(cited)];
    if (unique.length === 0 || unique.some((id) => !known.has(id))) return null;
    points.push({ title, kind, responseIds: unique });
  }
  return points.sort((a, b) => b.responseIds.length - a.responseIds.length);
}

/** 沒有被任何重點引用的回覆，依原本順序 */
export function uncitedResponses(points: SummaryPoint[], responseIds: string[]): string[] {
  const cited = new Set(points.flatMap((p) => p.responseIds));
  return responseIds.filter((id) => !cited.has(id));
}

/** 選擇題的回答數由規則計算，不交給 AI。answers 是每則回覆依題目順序的答案文字。 */
export function tallyChoices(questions: SurveyQuestion[], answers: string[][]): ChoiceTally[] {
  return questions.filter(({ kind }) => kind === "choice").map(({ index, text, options }) => ({
    question: text,
    counts: options.map(({ label }) => ({ label, count: answers.filter((a) => a[index] === label).length })),
  }));
}
