import { TASK_GRANT_SOURCE } from "../shared/points";
import type { PosTransactionOption, PurchaseEvidence } from "../shared/purchase";
import type { TaskCompletion } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { findCampaign, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { purchaseHistory } from "./invitations";
import { getDisplayTime } from "./settings";
import { completeWithEvidence, evidenceUsed, type EvidenceCheck } from "./task-grants";

const posSourcePrefix = "pos-transaction:";

export function memberPosTransactions(db: Db, memberId: string): PosTransactionOption[] {
  const rows = db.prepare(
    `SELECT p.id, s.name AS storeName, p.amount_ntd AS amountNtd, p.occurred_at AS occurredAt, p.state,
       EXISTS (SELECT 1 FROM point_transactions t WHERE t.source_kind = ? AND t.source_id = ? || p.id) AS used
     FROM pos_transactions p JOIN stores s ON s.id = p.store_id
     WHERE p.member_id = ? ORDER BY p.occurred_at DESC, p.id`,
  ).all(TASK_GRANT_SOURCE, posSourcePrefix, memberId) as (Omit<PosTransactionOption, "used"> & { used: number })[];
  return rows.map(({ used, ...row }) => ({ ...row, used: used === 1 }));
}

/** 依任務模板檢查一筆交易；任務頁帶入交易與實際核銷都用這個檢查 */
function checkPurchase(db: Db, memberId: string, campaign: Campaign, transactionId: string, displayTime: string): EvidenceCheck {
  const purchase = getTaskTemplate(campaign.templateId)?.purchase;
  if (!purchase) return { reason: "invalid-task" };
  const evidence = db.prepare(
    `SELECT p.brand_id AS brandId, p.store_id AS storeId, p.amount_ntd AS amountNtd,
            p.occurred_at AS occurredAt, p.state, s.brand_id AS storeBrandId
     FROM pos_transactions p JOIN stores s ON s.id = p.store_id
     WHERE p.id = ? AND p.member_id = ?`,
  ).get(transactionId, memberId) as PurchaseEvidence | undefined;
  if (!evidence) return { reason: "purchase-not-found" };
  const decision = purchase.verify(campaign, evidence, displayTime, purchaseHistory(db, memberId, campaign.brandId));
  if (decision !== "eligible") return { reason: decision };
  const sourceId = posSourcePrefix + transactionId;
  return evidenceUsed(db, sourceId) ? { reason: "purchase-already-used" } : { sourceId };
}

/** 會員在這個任務現在可以核銷的交易，取最近的一筆 */
export function redeemablePurchase(db: Db, memberId: string, campaign: Campaign): PosTransactionOption | null {
  const displayTime = getDisplayTime(db);
  return memberPosTransactions(db, memberId).find(({ id }) => "sourceId" in checkPurchase(db, memberId, campaign, id, displayTime)) ?? null;
}

export function submitPurchase(db: Db, memberId: string, campaignId: string, transactionId: string): TaskCompletion {
  if (!getTaskTemplate(findCampaign(db, campaignId).templateId)?.purchase) throw new HttpError(404, "找不到可參與的指定消費任務");
  return completeWithEvidence(db, memberId, campaignId, (campaign, displayTime) =>
    checkPurchase(db, memberId, campaign, transactionId, displayTime));
}
