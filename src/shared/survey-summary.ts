import { surveySummaryOutputSchema } from "./schemas";

export interface SummaryPoint {
  text: string;
  /** 支持這個重點的去識別化回覆編號，至少一筆 */
  responseIds: string[];
}

export interface SurveyTextResponse {
  id: string;
  text: string;
}

/**
 * 檢查 AI 摘要輸出：格式必須正確，且每個重點引用的回覆都必須存在於來源。
 * 引用不存在的回覆代表重點沒有原文支持，整份摘要視為失敗（回傳 null）。
 */
export function checkSurveySummary(output: unknown, responses: readonly SurveyTextResponse[]): SummaryPoint[] | null {
  const parsed = surveySummaryOutputSchema.safeParse(output);
  if (!parsed.success) return null;
  const known = new Set(responses.map(({ id }) => id));
  const points = parsed.data.map(({ text, responseIds }) => ({ text, responseIds: [...new Set(responseIds)] }));
  return points.every(({ responseIds }) => responseIds.every((id) => known.has(id))) ? points : null;
}

export interface SurveySummarySection {
  question: string;
  responseCount: number;
  points: SummaryPoint[];
}
