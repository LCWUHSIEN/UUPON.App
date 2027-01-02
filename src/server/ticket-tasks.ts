import type { TaskCompletion } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { verifyTicket, type TicketRecordOption } from "../shared/ticket-task";
import { findCampaign, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { completeWithEvidence, evidenceUsed } from "./task-grants";

const sourcePrefix = "ticket-use:";

interface TicketRow {
  id: string;
  title: string;
  brandId: string;
  storeId: string;
  storeName: string;
  occurredAt: string;
}

/** 會員自己核銷的票券，最近的在前 */
function ticketRows(db: Db, memberId: string): TicketRow[] {
  return db.prepare(
    `SELECT u.id, r.item_name AS title, r.brand_id AS brandId, u.store_id AS storeId, s.name AS storeName, u.display_time AS occurredAt
     FROM ticket_uses u JOIN tickets t ON t.id = u.ticket_id JOIN redemptions r ON r.id = t.redemption_id JOIN stores s ON s.id = u.store_id
     WHERE t.holder_id = ? ORDER BY u.display_time DESC, u.id`,
  ).all(memberId) as TicketRow[];
}

export function memberTicketRecords(db: Db, memberId: string, campaign: Campaign): TicketRecordOption[] {
  return ticketRows(db, memberId).filter((r) => r.brandId === campaign.brandId).map((r) => ({
    id: r.id, title: r.title, detail: r.storeName, occurredAt: r.occurredAt,
    used: evidenceUsed(db, sourcePrefix + r.id),
  }));
}

export function submitTicketTask(db: Db, memberId: string, campaignId: string, recordId: string): TaskCompletion {
  if (!getTaskTemplate(findCampaign(db, campaignId).templateId)?.ticket) throw new HttpError(404, "找不到可參與的票券任務");
  return completeWithEvidence(db, memberId, campaignId, (campaign, displayTime) => {
    const row = ticketRows(db, memberId).find((r) => r.id === recordId);
    if (!row) return { reason: "ticket-not-found" };
    const sourceId = sourcePrefix + row.id;
    if (evidenceUsed(db, sourceId)) return { reason: "ticket-already-used" };
    const decision = verifyTicket(campaign, row, displayTime);
    return decision === "eligible" ? { sourceId } : { reason: decision };
  });
}
