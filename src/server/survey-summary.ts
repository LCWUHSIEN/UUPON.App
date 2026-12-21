import { surveyOptions } from "../shared/templates";
import { checkSurveySummary, type SurveySummarySection } from "../shared/survey-summary";
import type { SurveySummaryProvider } from "./ai/survey-summary";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { getAiFailure } from "./settings";

export interface SurveyResponseView {
  id: string;
  /** 每一題的題目與（去識別化）答案 */
  items: { question: string; answer: string }[];
}

/**
 * 去識別化的問卷原文。只投影回覆編號、題目與答案，
 * 不含會員、驗證編號與時間（時間戳可與驗證紀錄對照）；排序用內部時間，但不輸出。
 */
export function surveyResponses(db: Db, campaignId: string): SurveyResponseView[] {
  findCampaign(db, campaignId);
  const rows = db.prepare(
    "SELECT id, questions, answers FROM survey_responses WHERE campaign_id = ? ORDER BY at, id",
  ).all(campaignId) as { id: string; questions: string; answers: string }[];
  return rows.map(({ id, questions, answers }) => {
    const q = JSON.parse(questions) as string[];
    const a = JSON.parse(answers) as string[];
    return { id, items: q.map((question, i) => ({ question, answer: a[i] ?? "" })) };
  });
}

/** 取出單一回覆原文，同時比對活動與回覆編號。 */
export function surveyResponse(db: Db, campaignId: string, responseId: string): SurveyResponseView {
  const found = surveyResponses(db, campaignId).find(({ id }) => id === responseId);
  if (!found) throw new HttpError(404, "找不到問卷回覆。");
  return found;
}

function aiUnavailable(): never {
  const message = "問卷摘要暫時無法提供，仍可查看問卷原文。";
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}

/** 依文字題整理摘要。沒有任何文字回覆的題目不產生摘要。AI 失敗時丟出 503，原文不受影響。 */
export async function surveySummary(db: Db, campaignId: string, provider: SurveySummaryProvider) {
  const campaign = findCampaign(db, campaignId);
  const responses = surveyResponses(db, campaignId);
  if (getAiFailure(db)) aiUnavailable();
  // 文字題 = 回覆中有填寫內容的題目；選擇題的固定答案不需要摘要。
  const choiceAnswers = new Set<string>(surveyOptions.map(({ label }) => label));
  const questions = [...new Set(responses.flatMap(({ items }) => items.map(({ question }) => question)))];
  const sections: SurveySummarySection[] = [];
  for (const question of questions) {
    const texts = responses.flatMap(({ id, items }) =>
      items.filter((item) => item.question === question && item.answer.trim() !== "" && !choiceAnswers.has(item.answer))
        .map((item) => ({ id, text: item.answer })));
    if (texts.length === 0) continue;
    let output: unknown;
    try {
      output = await provider.summarize({ campaignName: campaign.name, question, responses: texts });
    } catch {
      aiUnavailable();
    }
    const points = checkSurveySummary(output, texts);
    if (!points) aiUnavailable();
    sections.push({ question, responseCount: texts.length, points });
  }
  return { ai: { provider: provider.name, simulated: provider.simulated }, sections };
}
