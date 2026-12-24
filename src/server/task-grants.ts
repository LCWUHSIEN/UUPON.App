import { TASK_GRANT_SOURCE } from "../shared/points";
import { taskDecisionLabels, taskGrantEligibility, type TaskCompletion, type TaskRejection } from "../shared/task-verification";
import { findCampaign, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { appendPointTransaction, grantUsage, pointBalance } from "./points";
import { getDisplayTime, wallClock } from "./settings";

/** 這筆證據（POS 交易、核銷或贈送紀錄）是否已在任何活動用於發點 */
export function evidenceUsed(db: Db, sourceId: string): boolean {
  return db.prepare("SELECT 1 FROM point_transactions WHERE source_kind = ? AND source_id = ?").get(TASK_GRANT_SOURCE, sourceId) !== undefined;
}

export type EvidenceCheck = { reason: TaskRejection } | { sourceId: string };

/** 以證據完成任務：在同一筆交易檢查資格與證據、寫入驗證紀錄並發點。未通過也留下原因。 */
export function completeWithEvidence(
  db: Db, memberId: string, campaignId: string, check: (campaign: Campaign, displayTime: string) => EvidenceCheck,
): TaskCompletion {
  const result = db.transaction(() => {
    const campaign = findCampaign(db, campaignId);
    const displayTime = getDisplayTime(db);
    const at = wallClock();
    const record = (reason: TaskRejection | null) => db.prepare(
      `INSERT INTO task_verifications (member_id, campaign_id, template_id, result, reason, display_time, at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(memberId, campaignId, campaign.templateId, reason ? "rejected" : "passed", reason, displayTime, at).lastInsertRowid;

    const eligibility = taskGrantEligibility(campaign, displayTime.slice(0, 10), grantUsage(db, memberId, campaign));
    const checked = eligibility === "eligible" ? check(campaign, displayTime) : { reason: eligibility };
    if ("reason" in checked) {
      record(checked.reason);
      return checked;
    }
    const { reward } = campaign;
    if (reward === null) throw new Error("Eligible task is missing its reward");
    const verificationId = Number(record(null));
    const entry = { sourceKind: TASK_GRANT_SOURCE, sourceId: checked.sourceId, campaignId, delta: reward, at };
    const id = appendPointTransaction(db, { ...entry, memberId, verificationId });
    const completion: TaskCompletion = {
      progress: "completed", balance: pointBalance(db, memberId),
      transaction: { id, ...entry, campaignName: campaign.name, templateId: campaign.templateId },
    };
    return { completion };
  }).immediate();

  if ("reason" in result) {
    const message = taskDecisionLabels[result.reason];
    const missing = result.reason === "purchase-not-found" || result.reason === "ticket-not-found";
    throw new HttpError(missing ? 404 : 409, message, [{ code: result.reason, message }]);
  }
  return result.completion;
}
