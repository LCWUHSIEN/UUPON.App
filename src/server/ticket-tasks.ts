import { memberName } from "../shared/members";
import { TASK_GRANT_SOURCE } from "../shared/points";
import type { TaskCompletion } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { verifyTicket, type TicketActivity, type TicketRecordOption } from "../shared/ticket-task";
import { findCampaign, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { completeWithEvidence, evidenceUsed } from "./task-grants";

const sourcePrefix: Record<TicketActivity, string> = { use: "ticket-use:", gift: "ticket-gift:" };

interface TicketRow {
  id: string;
  title: string;
  brandId: string;
  storeId: string | null;
  storeName: string | null;
  friendId: string | null;
  occurredAt: string;
}

/** 會員自己核銷的票券，或自己送出且好友已領取的票券，最近的在前 */
function ticketRows(db: Db, memberId: string, activity: TicketActivity): TicketRow[] {
  const ticket = "JOIN redemptions r ON r.id = t.redemption_id";
  return db.prepare(activity === "use"
    ? `SELECT u.id, r.item_name AS title, r.brand_id AS brandId, u.store_id AS storeId, s.name AS storeName,
              NULL AS friendId, u.display_time AS occurredAt
       FROM ticket_uses u JOIN tickets t ON t.id = u.ticket_id ${ticket} JOIN stores s ON s.id = u.store_id
       WHERE t.holder_id = ? ORDER BY u.display_time DESC, u.id`
    : `SELECT g.id, r.item_name AS title, r.brand_id AS brandId, NULL AS storeId, NULL AS storeName,
              g.to_member_id AS friendId, g.claimed_display_time AS occurredAt
       FROM ticket_gifts g JOIN tickets t ON t.id = g.ticket_id ${ticket}
       WHERE g.from_member_id = ? AND g.status = 'claimed' ORDER BY g.claimed_display_time DESC, g.id`,
  ).all(memberId) as TicketRow[];
}

export function memberTicketRecords(db: Db, memberId: string, campaign: Campaign, activity: TicketActivity): TicketRecordOption[] {
  return ticketRows(db, memberId, activity).filter((r) => r.brandId === campaign.brandId).map((r) => ({
    id: r.id, title: r.title, detail: r.storeName ?? `送給${memberName(r.friendId!)}`, occurredAt: r.occurredAt,
    used: evidenceUsed(db, sourcePrefix[activity] + r.id),
  }));
}

/** 這位好友在同一個品牌已經讓贈送者領過點數 */
function friendRepeated(db: Db, memberId: string, row: TicketRow): boolean {
  return db.prepare(
    `SELECT 1 FROM ticket_gifts g JOIN tickets t ON t.id = g.ticket_id JOIN redemptions r ON r.id = t.redemption_id
     JOIN point_transactions p ON p.source_kind = ? AND p.source_id = ? || g.id
     WHERE g.from_member_id = ? AND g.to_member_id = ? AND r.brand_id = ?`,
  ).get(TASK_GRANT_SOURCE, sourcePrefix.gift, memberId, row.friendId, row.brandId) !== undefined;
}

export function submitTicketTask(db: Db, memberId: string, campaignId: string, recordId: string): TaskCompletion {
  const activity = getTaskTemplate(findCampaign(db, campaignId).templateId)?.ticket?.activity;
  if (!activity) throw new HttpError(404, "找不到可參與的票券任務");
  return completeWithEvidence(db, memberId, campaignId, (campaign, displayTime) => {
    const row = ticketRows(db, memberId, activity).find((r) => r.id === recordId);
    if (!row) return { reason: "ticket-not-found" };
    const sourceId = sourcePrefix[activity] + row.id;
    if (evidenceUsed(db, sourceId)) return { reason: "ticket-already-used" };
    const evidence = { ...row, friendRepeated: activity === "gift" && friendRepeated(db, memberId, row) };
    const decision = verifyTicket(campaign, evidence, displayTime);
    return decision === "eligible" ? { sourceId } : { reason: decision };
  });
}
