import { randomBytes, randomUUID } from "node:crypto";
import {
  giftClaimRejection, giftCreateRejection, giftExpiresAt, giftRejectionLabels,
  type GiftPreview, type GiftRejection, type SentGift, type StoredGiftStatus,
} from "../shared/gift";
import { memberName } from "../shared/members";
import { ticketStatus, type MemberTicket, type StoredTicketStatus } from "../shared/redemption";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { memberTicket, ticketStores } from "./redemptions";
import { displayDate, getDisplayTime, wallClock } from "./settings";

function reject(code: GiftRejection): never {
  const message = giftRejectionLabels[code];
  throw new HttpError(409, message, [{ code, message }]);
}

/** 建立贈送連結；票券留在贈送者名下，但等待領取時不能核銷。 */
export function createGift(db: Db, memberId: string, ticketId: string, message: string): MemberTicket {
  return db.transaction(() => {
    const ticket = memberTicket(db, memberId, ticketId);
    const reason = giftCreateRejection({ status: ticket.status, received: ticket.received !== null });
    if (reason) reject(reason);
    // 走到這裡仍是 pending 的，都是已經過期的舊連結
    db.prepare("UPDATE ticket_gifts SET status = 'expired' WHERE ticket_id = ? AND status = 'pending'").run(ticketId);
    db.prepare(
      `INSERT INTO ticket_gifts (id, token, ticket_id, from_member_id, message, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(randomUUID(), randomBytes(16).toString("base64url"), ticketId, memberId, message,
      giftExpiresAt(getDisplayTime(db), ticket.expiresOn), wallClock());
    return memberTicket(db, memberId, ticketId);
  }).immediate();
}

/** 收回還沒有人領取的贈送，連結立刻失效 */
export function cancelGift(db: Db, memberId: string, ticketId: string): MemberTicket {
  return db.transaction(() => {
    const { changes } = db.prepare(
      `UPDATE ticket_gifts SET status = 'cancelled', closed_at = ?
       WHERE ticket_id = ? AND from_member_id = ? AND status = 'pending'`,
    ).run(wallClock(), ticketId, memberId);
    if (changes === 0) {
      const claimed = db.prepare("SELECT 1 FROM ticket_gifts WHERE ticket_id = ? AND from_member_id = ? AND status = 'claimed'")
        .get(ticketId, memberId);
      if (claimed) reject("gift-claimed");
    }
    return memberTicket(db, memberId, ticketId);
  }).immediate();
}

interface GiftRow {
  id: string;
  ticketId: string;
  fromMemberId: string;
  toMemberId: string | null;
  message: string;
  status: StoredGiftStatus;
  expiresAt: string;
  holderId: string;
  ticketStored: StoredTicketStatus;
  ticketExpiresOn: string | null;
  title: string;
  brandId: string;
  brandName: string;
}

function findGift(db: Db, token: string, memberId: string) {
  const gift = db.prepare(
    `SELECT g.id, g.ticket_id AS ticketId, g.from_member_id AS fromMemberId, g.to_member_id AS toMemberId, g.message,
            g.status, g.expires_at AS expiresAt, t.holder_id AS holderId, t.status AS ticketStored,
            t.expires_on AS ticketExpiresOn, r.item_name AS title, b.id AS brandId, b.name AS brandName
     FROM ticket_gifts g JOIN tickets t ON t.id = g.ticket_id JOIN redemptions r ON r.id = t.redemption_id
     JOIN brands b ON b.id = r.brand_id WHERE g.token = ?`,
  ).get(token) as GiftRow | undefined;
  if (!gift) throw new HttpError(404, "找不到這個贈送連結，請向好友確認網址是否完整。");
  const ticketUsable = gift.holderId === gift.fromMemberId
    && ticketStatus(gift.ticketStored, gift.ticketExpiresOn, displayDate(db)) === "unused";
  return { ...gift, rejection: giftClaimRejection({ ...gift, ticketUsable }, memberId, getDisplayTime(db)) };
}

export function giftPreview(db: Db, memberId: string, token: string): GiftPreview {
  return db.transaction(() => {
    const { title, brandId, brandName, ticketId, ticketExpiresOn, fromMemberId, toMemberId, message, expiresAt, rejection } =
      findGift(db, token, memberId);
    return {
      title, brand: { id: brandId, name: brandName }, stores: ticketStores(db, ticketId), ticketExpiresOn,
      from: memberName(fromMemberId), message, expiresAt, rejection,
      claimedTicketId: toMemberId === memberId ? ticketId : null,
    };
  })();
}

/** 領取：在同一個交易內換持有人與票券編號，贈送者記下的舊編號不能再核銷。同一位會員重送時回傳同一張票券。 */
export function claimGift(db: Db, memberId: string, token: string): { ticketId: string } {
  return db.transaction(() => {
    const gift = findGift(db, token, memberId);
    if (gift.toMemberId === memberId) return { ticketId: gift.ticketId };
    if (gift.rejection) reject(gift.rejection);
    db.prepare("UPDATE ticket_gifts SET status = 'claimed', to_member_id = ?, closed_at = ?, claimed_display_time = ? WHERE id = ?")
      .run(memberId, wallClock(), getDisplayTime(db), gift.id);
    db.prepare("UPDATE tickets SET holder_id = ?, code = ? WHERE id = ?").run(memberId, randomUUID(), gift.ticketId);
    return { ticketId: gift.ticketId };
  }).immediate();
}

export function sentGifts(db: Db, memberId: string): SentGift[] {
  const rows = db.prepare(
    `SELECT g.id, r.item_name AS title, b.name AS brandName, g.to_member_id AS toMemberId, g.message, g.closed_at AS claimedAt
     FROM ticket_gifts g JOIN tickets t ON t.id = g.ticket_id JOIN redemptions r ON r.id = t.redemption_id
     JOIN brands b ON b.id = r.brand_id
     WHERE g.from_member_id = ? AND g.status = 'claimed' ORDER BY g.closed_at DESC, g.id`,
  ).all(memberId) as (Omit<SentGift, "to"> & { toMemberId: string })[];
  return rows.map(({ toMemberId, ...gift }) => ({ ...gift, to: memberName(toMemberId) }));
}
