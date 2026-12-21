import { surveySummarySchema } from "../shared/schemas";
import {
  acceptSummary, maskPersonalData, tallyChoices,
  type SurveyResponses, type SurveyResponseView, type SurveySummary,
} from "../shared/survey-summary";
import { getTaskTemplate } from "../shared/templates";
import type { SurveySummaryProvider } from "./ai/survey-summary";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { getAiFailure } from "./settings";

function surveyCampaign(db: Db, campaignId: string) {
  const campaign = findCampaign(db, campaignId);
  const survey = getTaskTemplate(campaign.templateId)?.survey;
  if (!survey) throw new HttpError(404, "此活動沒有品牌問卷");
  return { campaign, questions: survey.questions(campaign.templateFields) };
}

/**
 * 去識別化的回覆：只取這個活動通過驗證的回覆（通過驗證與發點在同一筆交易完成，所以等於已成功發點）。
 * 只投影回覆編號、題目與答案，不帶會員、驗證編號與時間；答案再遮蔽像電話、Email 的內容。
 * 依回覆編號（隨機的 UUID）排序，不依驗證順序：否則「回覆 #3」就是任務驗證紀錄裡第 3 筆通過的會員。
 */
function responseViews(db: Db, campaignId: string): SurveyResponseView[] {
  const rows = db.prepare(
    `SELECT r.id, r.questions, r.answers FROM survey_responses r
     JOIN task_verifications v ON v.response_id = r.id AND v.result = 'passed'
     WHERE r.campaign_id = ? ORDER BY r.id`,
  ).all(campaignId) as { id: string; questions: string; answers: string }[];
  return rows.map((row, i) => {
    const questions = JSON.parse(row.questions) as string[];
    const answers = JSON.parse(row.answers) as string[];
    return {
      id: row.id,
      number: i + 1,
      answers: questions.map((question, q) => ({ question, answer: maskPersonalData(answers[q] ?? "") })),
    };
  });
}

export function surveyResponses(db: Db, campaignId: string): SurveyResponses {
  return db.transaction(() => {
    const { campaign } = surveyCampaign(db, campaignId);
    return { campaignName: campaign.name, responses: responseViews(db, campaignId) };
  })();
}

function aiUnavailable(): never {
  const message = "摘要暫時無法產生，請直接查看下方的問卷原文。";
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}

/** 問卷摘要：AI 只歸納開放式題目的文字；選擇題統計與引用檢查由規則決定。AI 失敗時丟出 503。 */
export async function summarizeSurvey(db: Db, campaignId: string, provider: SurveySummaryProvider): Promise<SurveySummary> {
  const { questions, responses } = db.transaction(() => ({
    questions: surveyCampaign(db, campaignId).questions,
    responses: responseViews(db, campaignId),
  }))();
  if (getAiFailure(db)) aiUnavailable();

  const openQuestions = questions.filter(({ kind }) => kind === "text").map(({ index, text }) => ({
    question: text,
    answers: responses.map((r) => ({ responseId: r.id, text: r.answers[index]?.answer ?? "" })).filter((a) => a.text),
  }));
  let output: unknown;
  try {
    output = await provider.summarize({ questions: openQuestions });
  } catch {
    aiUnavailable();
  }
  const parsed = surveySummarySchema.safeParse(output);
  const points = parsed.success ? acceptSummary(parsed.data, responses.map((r) => r.id)) : null;
  if (!points) aiUnavailable();
  return {
    ai: { provider: provider.name, simulated: provider.simulated },
    responseCount: responses.length,
    choices: tallyChoices(questions, responses.map((r) => r.answers.map((a) => a.answer))),
    points,
  };
}
