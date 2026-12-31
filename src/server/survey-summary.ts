import { surveySummarySchema } from "../shared/schemas";
import {
  acceptSummary, EVIDENCE_PER_POINT, maskPersonalData, RESPONSE_PAGE_SIZE, tallyChoices, uncitedResponses,
  type SurveyResponses, type SurveyResponseView, type SummaryPoint, type SurveySummary,
} from "../shared/survey-summary";
import { getTaskTemplate } from "../shared/templates";
import type { SurveySummaryProvider } from "./ai/survey-summary";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { AiError, failAi, invalidOutput } from "./ai/failure";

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
function responseViews(db: Db, campaignId: string, page?: number): SurveyResponseView[] {
  const offset = page ? (page - 1) * RESPONSE_PAGE_SIZE : 0;
  const rows = db.prepare(
    `SELECT r.id, r.questions, r.answers FROM survey_responses r
     JOIN task_verifications v ON v.response_id = r.id AND v.result = 'passed'
     WHERE r.campaign_id = ? ORDER BY r.id LIMIT ? OFFSET ?`,
  ).all(campaignId, page ? RESPONSE_PAGE_SIZE : -1, offset) as { id: string; questions: string; answers: string }[];
  return rows.map((row, i) => {
    const questions = JSON.parse(row.questions) as string[];
    const answers = JSON.parse(row.answers) as string[];
    return {
      id: row.id,
      number: offset + i + 1,
      answers: questions.map((question, q) => ({ question, answer: maskPersonalData(answers[q] ?? "") })),
    };
  });
}

/** 各活動通過驗證的問卷回覆數 */
export function surveyResponseCounts(db: Db): Map<string, number> {
  const rows = db.prepare(
    `SELECT campaign_id AS id, COUNT(*) AS n FROM task_verifications
     WHERE result = 'passed' AND response_id IS NOT NULL GROUP BY campaign_id`,
  ).all() as { id: string; n: number }[];
  return new Map(rows.map(({ id, n }) => [id, n]));
}

/** 摘要失敗時仍可查詢整份問卷，不受原文分頁限制。 */
export function surveyChoices(db: Db, campaignId: string) {
  return db.transaction(() => {
    const { questions } = surveyCampaign(db, campaignId);
    return tallyChoices(questions, responseViews(db, campaignId).map(r => r.answers.map(a => a.answer)));
  })();
}

export function surveyResponses(db: Db, campaignId: string, page?: number): SurveyResponses {
  return db.transaction(() => {
    const { campaign } = surveyCampaign(db, campaignId);
    const total = db.prepare(
      `SELECT COUNT(*) FROM survey_responses r
       JOIN task_verifications v ON v.response_id = r.id AND v.result = 'passed' WHERE r.campaign_id = ?`,
    ).pluck().get(campaignId) as number;
    return { campaignName: campaign.name, total, pageSize: RESPONSE_PAGE_SIZE, responses: responseViews(db, campaignId, page) };
  })();
}

/** 每個活動最近一次成功的重點；input 是當時送給 AI 的內容，回覆有增加就會不同。只存在記憶體，重開伺服器後重新產生。 */
export type SummaryCache = Map<string, { input: string; points: SummaryPoint[] }>;

/**
 * 問卷摘要：AI 只歸納開放式題目的文字；選擇題統計、引用檢查、排序與遺漏檢查由規則決定。AI 失敗時丟出 503。
 * 回覆沒有變動時沿用上次的重點，不再呼叫 AI；refresh 為 true 時一定重新產生。
 */
export async function summarizeSurvey(db: Db, campaignId: string, provider: SurveySummaryProvider, cache: SummaryCache, refresh = false): Promise<SurveySummary> {
  const { questions, responses } = db.transaction(() => ({
    questions: surveyCampaign(db, campaignId).questions,
    responses: responseViews(db, campaignId),
  }))();
  const fail = (error: unknown) => failAi(db, error, {
    source: "survey-summary", provider: provider.name, reasonFor: "admin", message: "摘要暫時無法產生，請直接查看下方的問卷原文。",
  });

  // 交給 AI 的是短編號：輸出較短，回應較快，模型也比較不會抄錯
  const idByAlias = new Map(responses.map((r) => [`r${r.number}`, r.id]));
  const openQuestions = questions.filter(({ kind }) => kind === "text").map(({ index, text }) => ({
    question: text,
    answers: responses.map((r) => ({ responseId: `r${r.number}`, text: r.answers[index]?.answer ?? "" })).filter((a) => a.text),
  }));
  const answered = new Set(openQuestions.flatMap((q) => q.answers.map((a) => a.responseId)));
  const input = JSON.stringify([provider.name, openQuestions, [...idByAlias.values()]]);
  const cached = cache.get(campaignId);
  const points = !refresh && cached?.input === input ? cached.points : await generatePoints(provider, openQuestions, idByAlias).catch(fail);
  cache.set(campaignId, { input, points });

  const uncited = uncitedResponses(points, [...answered].map((alias) => idByAlias.get(alias)!));
  const shown = new Set([...points.map((p) => p.responseIds), uncited].flatMap((ids) => ids.slice(0, EVIDENCE_PER_POINT)));
  return {
    evidence: responses.filter(({ id }) => shown.has(id)),
    ai: { provider: provider.name, simulated: provider.simulated },
    responseCount: responses.length,
    choices: tallyChoices(questions, responses.map((r) => r.answers.map((a) => a.answer))),
    points,
    uncited,
  };
}

/**
 * 產生重點並由規則檢查：格式不符、引用錯誤或漏掉回覆時，把問題告訴 AI，請它重做一次。
 * 重做後仍有回覆沒被引用就採用遺漏較少的那次，由畫面列為未歸入重點，不替 AI 補上。
 */
async function generatePoints(
  provider: SurveySummaryProvider,
  questions: Parameters<SurveySummaryProvider["summarize"]>[0]["questions"],
  idByAlias: Map<string, string>,
): Promise<SummaryPoint[]> {
  const answered = [...new Set(questions.flatMap((q) => q.answers.map((a) => a.responseId)))];
  if (answered.length === 0) return [];
  const check = (output: unknown) => {
    const parsed = surveySummarySchema.safeParse(output);
    if (!parsed.success) return { error: invalidOutput(parsed.error) };
    const points = acceptSummary(parsed.data, [...idByAlias.keys()]);
    if (!points) return { error: new AiError("invalid-output", "responseIds：引用了不存在的回覆，或沒有引用") };
    return { points, missing: uncitedResponses(points, answered) };
  };

  const first = check(await provider.summarize({ questions }));
  let accepted = first.points && first;
  if (!first.points || first.missing.length > 0) {
    const problem = first.points
      ? `這些回覆沒有被任何重點引用：${first.missing.join("、")}。有表達意見的都要歸入重點。`
      : `格式或引用不符合規定：${first.error.message}。responseIds 只能用提供的編號。`;
    // 重做失敗不影響已經可用的第一次結果
    const second = await provider.summarize({ questions, problem }).then(check, (error: unknown) => ({ error, points: undefined }));
    if (second.points && (!accepted || second.missing.length < accepted.missing.length)) accepted = second;
    if (!accepted) throw second.error ?? first.error;
  }
  return accepted!.points.map((p) => ({ ...p, responseIds: p.responseIds.map((alias) => idByAlias.get(alias)!) }));
}
