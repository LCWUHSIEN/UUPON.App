import { randomUUID } from "node:crypto";
import { TASK_GRANT_SOURCE } from "../shared/points";
import {
  surveyEligibility,
  taskDecisionLabels,
  type CampaignTaskRecords,
  type SurveyCompletion,
  type TaskDetail,
  type TaskRejection,
  type VerificationRecord,
} from "../shared/task-verification";
import { getTaskTemplate, type SurveyAnswer } from "../shared/templates";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { appendPointTransaction, campaignGrants, grantUsage, pointBalance } from "./points";
import { getDisplayTime, wallClock } from "./settings";

export function memberTask(db: Db, memberId: string, campaignId: string): TaskDetail {
  return db.transaction((): TaskDetail => {
    const campaign = findCampaign(db, campaignId);
    const usage = grantUsage(db, memberId, campaignId);
    const eligibility = surveyEligibility(campaign, getDisplayTime(db).slice(0, 10), usage);
    const survey = getTaskTemplate(campaign.templateId)?.survey;
    if (eligibility === "inactive" || !survey) throw new HttpError(404, "找不到可參與的任務");
    const { name, copy, startDate, endDate, reward } = campaign;
    return {
      name, copy, startDate, endDate, reward, eligibility,
      requirement: survey.requirement,
      questions: survey.questions(campaign.templateFields),
      progress: usage.claimed ? "completed" : "not-started",
    };
  })();
}

export function submitSurvey(db: Db, memberId: string, campaignId: string, answers: SurveyAnswer[] | null): SurveyCompletion {
  const result = db.transaction(() => {
    const campaign = findCampaign(db, campaignId);
    const displayTime = getDisplayTime(db);
    const at = wallClock();
    const eligibility = surveyEligibility(campaign, displayTime.slice(0, 10), grantUsage(db, memberId, campaignId));
    const insertVerification = db.prepare(
      `INSERT INTO task_verifications
         (member_id, campaign_id, template_id, result, reason, response_id, display_time, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const reject = (reason: TaskRejection) => {
      insertVerification.run(memberId, campaignId, campaign.templateId, "rejected", reason, null, displayTime, at);
      return { reason };
    };
    if (eligibility !== "eligible") return reject(eligibility);

    const survey = getTaskTemplate(campaign.templateId)?.survey;
    const { reward } = campaign;
    if (!survey || reward === null) throw new Error("Eligible survey is missing its template or reward");
    const response = answers && survey.verify(campaign.templateFields, answers);
    if (!response) return reject("invalid-answers");

    const responseId = randomUUID();
    db.prepare(
      "INSERT INTO survey_responses (id, campaign_id, questions, answers, at) VALUES (?, ?, ?, ?, ?)",
    ).run(responseId, campaignId, JSON.stringify(response.questions), JSON.stringify(response.answers), at);
    const { lastInsertRowid } = insertVerification.run(
      memberId, campaignId, campaign.templateId, "passed", null, responseId, displayTime, at,
    );

    const entry = {
      sourceKind: TASK_GRANT_SOURCE, sourceId: `verification:${lastInsertRowid}`, campaignId, delta: reward, at,
    };
    const id = appendPointTransaction(db, { ...entry, memberId, verificationId: Number(lastInsertRowid) });
    const completion: SurveyCompletion = {
      progress: "completed", balance: pointBalance(db, memberId),
      transaction: { id, ...entry, campaignName: campaign.name },
    };
    return { completion };
  }).immediate();

  if ("reason" in result) {
    const message = taskDecisionLabels[result.reason];
    throw new HttpError(result.reason === "invalid-answers" ? 422 : 409, message, [{ code: result.reason, message }]);
  }
  return result.completion;
}

export function campaignTaskRecords(db: Db, campaignId: string): CampaignTaskRecords {
  return db.transaction(() => {
    findCampaign(db, campaignId);
    const verifications = db.prepare(
      `SELECT id, member_id AS memberId, template_id AS templateId, result, reason,
              display_time AS displayTime, at
       FROM task_verifications WHERE campaign_id = ? ORDER BY id`,
    ).all(campaignId) as VerificationRecord[];
    return { verifications, grants: campaignGrants(db, campaignId) };
  })();
}
