import { randomUUID } from "node:crypto";
import { TASK_GRANT_SOURCE } from "../shared/points";
import {
  surveyEligibility,
  taskGrantEligibility,
  type PurchaseTaskDetail,
  RECENT_RECORDS,
  taskDecisionLabels,
  type CampaignParticipation,
  type CampaignTaskRecords,
  type SurveyCompletion,
  type TaskDetail,
  type TicketTaskDetail,
  type TaskRejection,
  type VerificationRecord,
} from "../shared/task-verification";
import { getTaskTemplate, type SurveyAnswer } from "../shared/templates";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { imageUrl } from "./images";
import { appendPointTransaction, campaignGrants, grantUsage, pointBalance } from "./points";
import { memberPosTransactions, redeemablePurchase } from "./purchases";
import { memberTicketRecords } from "./ticket-tasks";
import { getDisplayTime, wallClock } from "./settings";

export function memberTask(db: Db, memberId: string, campaignId: string): TaskDetail | PurchaseTaskDetail | TicketTaskDetail {
  return db.transaction((): TaskDetail | PurchaseTaskDetail | TicketTaskDetail => {
    const campaign = findCampaign(db, campaignId);
    const usage = grantUsage(db, memberId, campaign);
    const eligibility = taskGrantEligibility(campaign, getDisplayTime(db).slice(0, 10), usage);
    const template = getTaskTemplate(campaign.templateId);
    if (eligibility === "inactive") throw new HttpError(404, "找不到可參與的任務");

    const { name, copy, startDate, endDate, reward, giveaway } = campaign;
    const brand = db.prepare("SELECT id, name, category_id, photo_image_id FROM brands WHERE id = ?")
      .get(campaign.brandId) as TaskDetail["brand"] & { category_id: string; photo_image_id: string | null };
    const common = {
      campaignId, photoUrl: campaign.photoUrl, brandPhotoUrl: imageUrl(brand.photo_image_id), categoryId: brand.category_id,
      name, copy, startDate, endDate, reward, giveaway, eligibility,
      brand: { id: brand.id, name: brand.name },
      stores: campaign.storeIds.map((id) => db.prepare("SELECT id, name FROM stores WHERE id = ?").get(id) as TaskDetail["stores"][number]),
      progress: usage.claimed ? "completed" as const : "not-started" as const,
    };
    if (template?.survey) {
      return { ...common,
        requirement: template.requirement(campaign.templateFields),
        questions: template.survey.questions(campaign.templateFields),
      };
    }
    if (template?.purchase) {
      const minSpend = campaign.templateFields.minSpend;
      return { ...common, kind: "purchase",
        requirement: template.requirement(campaign.templateFields),
        minSpend: typeof minSpend === "number" ? minSpend : null,
        balance: pointBalance(db, memberId),
        transactions: memberPosTransactions(db, memberId),
        redeemable: redeemablePurchase(db, memberId, campaign),
      };
    }
    if (template?.ticket) {
      return { ...common, kind: "ticket",
        requirement: template.requirement(campaign.templateFields),
        balance: pointBalance(db, memberId),
        records: memberTicketRecords(db, memberId, campaign, template.ticket.activity),
      };
    }
    throw new HttpError(404, "找不到可參與的任務");
  })();
}

export function submitSurvey(db: Db, memberId: string, campaignId: string, answers: SurveyAnswer[] | null): SurveyCompletion {
  const result = db.transaction(() => {
    const campaign = findCampaign(db, campaignId);
    const displayTime = getDisplayTime(db);
    const at = wallClock();
    const eligibility = surveyEligibility(campaign, displayTime.slice(0, 10), grantUsage(db, memberId, campaign));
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
      transaction: { id, ...entry, campaignName: campaign.name, templateId: campaign.templateId },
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

/** 各活動通過驗證的完成人數 */
export function passedCounts(db: Db): Map<string, number> {
  const rows = db.prepare("SELECT campaign_id AS id, COUNT(*) AS n FROM task_verifications WHERE result = 'passed' GROUP BY campaign_id").all() as { id: string; n: number }[];
  return new Map(rows.map(({ id, n }) => [id, n]));
}

/** 參與概況：總數由資料庫計算，不載入全部紀錄 */
export function campaignParticipation(db: Db, campaignId: string): CampaignParticipation {
  return db.transaction(() => {
    const { quota, budget } = findCampaign(db, campaignId);
    const passed = db.prepare("SELECT COUNT(*) FROM task_verifications WHERE campaign_id = ? AND result = 'passed'")
      .pluck().get(campaignId) as number;
    const issuedPoints = db.prepare(
      `SELECT COALESCE(SUM(delta), 0) FROM point_transactions WHERE campaign_id = ? AND source_kind = '${TASK_GRANT_SOURCE}'`,
    ).pluck().get(campaignId) as number;
    const rejections = db.prepare(
      `SELECT reason, COUNT(*) AS count FROM task_verifications WHERE campaign_id = ? AND result = 'rejected'
       GROUP BY reason ORDER BY count DESC, reason`,
    ).all(campaignId) as CampaignParticipation["rejections"];
    const recent = db.prepare(
      `SELECT v.id, v.member_id AS memberId, v.result, v.reason, v.at, p.delta AS points
       FROM task_verifications v
       LEFT JOIN point_transactions p ON p.verification_id = v.id AND p.source_kind = '${TASK_GRANT_SOURCE}'
       WHERE v.campaign_id = ? ORDER BY v.id DESC LIMIT ?`,
    ).all(campaignId, RECENT_RECORDS) as CampaignParticipation["recent"];
    return { quota, budget, passed, issuedPoints, rejections, recent };
  })();
}
