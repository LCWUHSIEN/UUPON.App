import { TASK_GRANT_SOURCE } from "../shared/points";
import type { PosTransactionOption, PurchaseEvidence } from "../shared/purchase";
import {
  taskDecisionLabels, taskGrantEligibility,
  type TaskCompletion, type TaskRejection,
} from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { findCampaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { appendPointTransaction, grantUsage, pointBalance } from "./points";
import { getDisplayTime, wallClock } from "./settings";

const posSourcePrefix = "pos-transaction:";

/** Allow the candidate to run on the migrated baseline before the POS table can ship. */
export function hasPosTransactions(db: Db): boolean {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'pos_transactions'").get());
}

export function memberPosTransactions(db: Db, memberId: string): PosTransactionOption[] {
  const rows = db.prepare(
    `SELECT p.id, s.name AS storeName, p.amount_ntd AS amountNtd, p.occurred_at AS occurredAt, p.state,
       EXISTS (SELECT 1 FROM point_transactions t WHERE t.source_kind = ? AND t.source_id = ? || p.id) AS used
     FROM pos_transactions p JOIN stores s ON s.id = p.store_id
     WHERE p.member_id = ? ORDER BY p.occurred_at DESC, p.id`,
  ).all(TASK_GRANT_SOURCE, posSourcePrefix, memberId) as (Omit<PosTransactionOption, "used"> & { used: number })[];
  return rows.map(({ used, ...row }) => ({ ...row, used: used === 1 }));
}

export function submitPurchase(db: Db, memberId: string, campaignId: string, transactionId: string): TaskCompletion {
  const result = db.transaction(() => {
    const campaign = findCampaign(db, campaignId);
    const purchase = getTaskTemplate(campaign.templateId)?.purchase;
    if (!purchase || !hasPosTransactions(db)) throw new HttpError(404, "找不到可參與的指定消費任務");

    const displayTime = getDisplayTime(db);
    const at = wallClock();
    const insertVerification = db.prepare(
      `INSERT INTO task_verifications (member_id, campaign_id, template_id, result, reason, display_time, at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const reject = (reason: TaskRejection) => {
      insertVerification.run(memberId, campaignId, campaign.templateId, "rejected", reason, displayTime, at);
      return { reason };
    };

    const eligibility = taskGrantEligibility(campaign, displayTime.slice(0, 10), grantUsage(db, memberId, campaignId));
    if (eligibility !== "eligible") return reject(eligibility);

    const evidence = db.prepare(
      `SELECT p.brand_id AS brandId, p.store_id AS storeId, p.amount_ntd AS amountNtd,
              p.occurred_at AS occurredAt, p.state, s.brand_id AS storeBrandId
       FROM pos_transactions p JOIN stores s ON s.id = p.store_id
       WHERE p.id = ? AND p.member_id = ?`,
    ).get(transactionId, memberId) as PurchaseEvidence | undefined;
    if (!evidence) return reject("purchase-not-found");
    const decision = purchase.verify(campaign, evidence, displayTime);
    if (decision !== "eligible") return reject(decision);

    const sourceId = posSourcePrefix + transactionId;
    const used = db.prepare("SELECT 1 FROM point_transactions WHERE source_kind = ? AND source_id = ?")
      .get(TASK_GRANT_SOURCE, sourceId);
    if (used) return reject("purchase-already-used");

    const { reward } = campaign;
    if (reward === null) throw new Error("Eligible purchase is missing its reward");
    const { lastInsertRowid } = insertVerification.run(
      memberId, campaignId, campaign.templateId, "passed", null, displayTime, at,
    );
    const entry = { sourceKind: TASK_GRANT_SOURCE, sourceId, campaignId, delta: reward, at };
    const id = appendPointTransaction(db, { ...entry, memberId, verificationId: Number(lastInsertRowid) });
    const completion: TaskCompletion = {
      progress: "completed", balance: pointBalance(db, memberId),
      transaction: { id, ...entry, campaignName: campaign.name },
    };
    return { completion };
  }).immediate();

  if ("reason" in result) {
    const message = taskDecisionLabels[result.reason];
    throw new HttpError(result.reason === "purchase-not-found" ? 404 : 409, message, [{ code: result.reason, message }]);
  }
  return result.completion;
}
