import { randomUUID } from "node:crypto";
import {
  demoMerchantBonus,
  isRedemptionItemAvailable,
  isRedemptionItemExpired,
  popularItems,
  redemptionRejection,
  redemptionRejectionLabels,
  REDEMPTION_SOURCE,
  ticketStatus,
  ticketUseRejection,
  ticketUseRejectionLabels,
  type AdminRedemption,
  type MemberTicket,
  type RedemptionItem,
  type RedemptionRequest,
  type RedemptionResult,
  type StoredTicketStatus,
  type TicketUseResult,
} from "../shared/redemption";
import { memberName } from "../shared/members";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { imageUrl } from "./images";
import { appendPointTransaction, pointBalance } from "./points";
import { displayDate, getDisplayTime, wallClock } from "./settings";

const itemQuery = `SELECT i.id, i.kind, i.title, i.point_cost AS pointCost, i.ticket_expires_on AS expiresOn,
                           i.active, p.description, b.id AS brandId, b.name AS brandName,
                           p.photo_image_id AS photoImageId, b.logo_image_id AS logoImageId
                    FROM redemption_items i JOIN products p ON p.id = i.product_id
                    JOIN brands b ON b.id = p.brand_id`;

interface ItemRow extends Omit<RedemptionItem, "brand" | "stores" | "photoUrl"> {
  active: 0 | 1;
  brandId: string;
  brandName: string;
  photoImageId: string | null;
  logoImageId: string | null;
}

function catalogItem(db: Db, { brandId, brandName, photoImageId, logoImageId, active, ...item }: ItemRow) {
  const stores = db.prepare(
    `SELECT s.id, s.name, s.brand_id AS brandId FROM redemption_item_stores m
     JOIN stores s ON s.id = m.store_id WHERE m.item_id = ? ORDER BY s.id`,
  ).all(item.id) as RedemptionItem["stores"];
  return { active: active === 1, item: {
    ...item, photoUrl: imageUrl(photoImageId), brand: { id: brandId, name: brandName, logoUrl: imageUrl(logoImageId) }, stores,
  } };
}

export function redemptionItems(db: Db, category?: string): RedemptionItem[] {
  return db.transaction(() => {
    const today = displayDate(db);
    const rows = db.prepare(
      `${itemQuery} WHERE i.active = 1 AND (? IS NULL OR b.category_id = ?)
       ORDER BY i.featured_rank IS NULL, i.featured_rank, i.id`,
    ).all(category || null, category || null) as ItemRow[];
    return rows.map((row) => catalogItem(db, row))
      .filter(({ item, active }) => isRedemptionItemAvailable({ ...item, active }, today))
      .map(({ item }) => item);
  })();
}

/** 過了兌換期限、已不在商城的項目，供智慧搜尋說明找不到的原因 */
export function expiredRedemptionItems(db: Db): RedemptionItem[] {
  const today = displayDate(db);
  return (db.prepare(`${itemQuery} ORDER BY i.id`).all() as ItemRow[]).map((row) => catalogItem(db, row))
    .filter(({ item, active }) => isRedemptionItemExpired({ ...item, active }, today))
    .map(({ item }) => item);
}

/** 首頁的熱門兌換商品，次數取自全部兌換紀錄 */
export function popularRedemptionItems(db: Db, category?: string): RedemptionItem[] {
  return db.transaction(() => {
    const counts = db.prepare("SELECT item_id AS id, COUNT(*) AS count FROM redemptions GROUP BY item_id")
      .all() as { id: string; count: number }[];
    return popularItems(redemptionItems(db, category), new Map(counts.map(({ id, count }) => [id, count])));
  })();
}

function findOffer(db: Db, itemId: string) {
  const row = db.prepare(`${itemQuery} WHERE i.id = ?`).get(itemId) as ItemRow | undefined;
  if (!row) throw new HttpError(404, "找不到兌換項目。");
  return catalogItem(db, row);
}

export function memberRedemptionItem(db: Db, memberId: string, itemId: string) {
  return db.transaction(() => {
    const { item, active } = findOffer(db, itemId);
    if (!isRedemptionItemAvailable({ ...item, active }, displayDate(db))) throw new HttpError(404, "找不到可兌換的項目。");
    return { item, balance: pointBalance(db, memberId) };
  })();
}

interface StoredRedemption extends Omit<RedemptionResult, "replayed" | "balance"> {
  itemId: string;
}

function reject(code: keyof typeof redemptionRejectionLabels): never {
  const message = redemptionRejectionLabels[code];
  throw new HttpError(409, message, [{ code, message }]);
}

export function redeemItem(db: Db, memberId: string, request: RedemptionRequest): RedemptionResult {
  try {
    return db.transaction(() => {
      const previous = db.prepare(
        `SELECT r.id AS redemptionId, r.item_id AS itemId, r.points_spent AS pointsSpent,
                r.point_transaction_id AS pointTransactionId, t.id AS ticketId
         FROM redemptions r JOIN tickets t ON t.redemption_id = r.id
         WHERE r.member_id = ? AND r.request_id = ?`,
      ).get(memberId, request.requestId) as StoredRedemption | undefined;
      const balance = pointBalance(db, memberId);

      if (previous) {
        const { itemId, ...receipt } = previous;
        if (itemId !== request.itemId || receipt.pointsSpent !== request.expectedPoints) reject("request-conflict");
        return { ...receipt, balance, replayed: true };
      }

      const { active, item } = findOffer(db, request.itemId);
      const reason = redemptionRejection({ ...item, active }, displayDate(db), request.expectedPoints, balance);
      if (reason) reject(reason);

      const redemptionId = randomUUID();
      const ticketId = randomUUID();
      const at = wallClock();
      const pointTransactionId = appendPointTransaction(db, {
        memberId, campaignId: null, sourceKind: REDEMPTION_SOURCE, sourceId: redemptionId, delta: -item.pointCost, at,
      });
      db.prepare(
        `INSERT INTO redemptions (id, member_id, item_id, brand_id, request_id, point_transaction_id, points_spent, item_name, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(redemptionId, memberId, item.id, item.brand.id, request.requestId, pointTransactionId, item.pointCost, item.title, at);
      db.prepare("INSERT INTO tickets (id, code, redemption_id, holder_id, expires_on) VALUES (?, ?, ?, ?, ?)")
        .run(ticketId, ticketId, redemptionId, memberId, item.expiresOn);
      const attachStore = db.prepare("INSERT INTO ticket_stores (ticket_id, store_id) VALUES (?, ?)");
      for (const store of item.stores) attachStore.run(ticketId, store.id);

      return {
        redemptionId, ticketId, pointTransactionId, pointsSpent: item.pointCost,
        balance: pointBalance(db, memberId), replayed: false,
      };
    }).immediate();
  } catch (error) {
    if (error instanceof Error && "code" in error && typeof error.code === "string" && error.code.startsWith("SQLITE_BUSY")) {
      const message = "系統處理中，請重試原兌換請求。";
      throw new HttpError(503, message, [{ code: "redemption-busy", message }]);
    }
    throw error;
  }
}

/** 等待領取的贈送；@displayTime 由呼叫端提供 */
const OPEN_GIFT = "og.ticket_id = t.id AND og.status = 'pending' AND og.expires_at >= @displayTime";

export function ticketStores(db: Db, ticketId: string): MemberTicket["stores"] {
  return db.prepare(
    `SELECT s.id, s.name, s.brand_id AS brandId FROM ticket_stores m JOIN stores s ON s.id = m.store_id
     WHERE m.ticket_id = ? ORDER BY s.id`,
  ).all(ticketId) as MemberTicket["stores"];
}

interface TicketRow extends Omit<MemberTicket, "brand" | "stores" | "status" | "usedStore" | "gift" | "received"> {
  brandId: string;
  brandName: string;
  usedStoreId: string | null;
  usedStoreName: string | null;
  status: StoredTicketStatus;
  giftToken: string | null;
  giftMessage: string;
  giftExpiresAt: string;
  giverId: string | null;
  giverMessage: string;
}

/** 會員目前持有的票券：自己兌換的（還沒被領走）與好友送的 */
export function memberTickets(db: Db, memberId: string, ticketId?: string): MemberTicket[] {
  return db.transaction(() => {
    const displayTime = getDisplayTime(db);
    const rows = db.prepare(
      `SELECT t.id, t.code, t.status, t.expires_on AS expiresOn, r.id AS redemptionId, r.item_id AS itemId, r.item_name AS title,
              CASE WHEN cg.id IS NULL THEN r.points_spent END AS pointsSpent, COALESCE(cg.closed_at, r.at) AS at,
              b.id AS brandId, b.name AS brandName, u.at AS usedAt, u.store_id AS usedStoreId, us.name AS usedStoreName,
              og.token AS giftToken, og.message AS giftMessage, og.expires_at AS giftExpiresAt,
              cg.from_member_id AS giverId, cg.message AS giverMessage
       FROM tickets t JOIN redemptions r ON r.id = t.redemption_id JOIN brands b ON b.id = r.brand_id
       LEFT JOIN ticket_uses u ON u.ticket_id = t.id LEFT JOIN stores us ON us.id = u.store_id
       LEFT JOIN ticket_gifts og ON ${OPEN_GIFT}
       LEFT JOIN ticket_gifts cg ON cg.ticket_id = t.id AND cg.status = 'claimed'
       WHERE t.holder_id = @memberId AND (@ticketId IS NULL OR t.id = @ticketId) ORDER BY COALESCE(cg.closed_at, r.at) DESC, r.id DESC`,
    ).all({ memberId, ticketId: ticketId ?? null, displayTime }) as TicketRow[];
    return rows.map(({
      brandId, brandName, status, usedStoreId, usedStoreName, giftToken, giftMessage, giftExpiresAt, giverId, giverMessage, ...ticket
    }) => {
      const current = ticketStatus(status, ticket.expiresOn, displayTime.slice(0, 10), giftToken !== null);
      return {
        ...ticket, brand: { id: brandId, name: brandName }, status: current,
        usedStore: usedStoreId && usedStoreName ? { id: usedStoreId, name: usedStoreName } : null,
        stores: ticketStores(db, ticket.id),
        gift: current === "gifting" && giftToken ? { token: giftToken, message: giftMessage, expiresAt: giftExpiresAt } : null,
        received: giverId ? { from: memberName(giverId), message: giverMessage } : null,
      };
    });
  })();
}

export function memberTicket(db: Db, memberId: string, ticketId: string): MemberTicket {
  const [ticket] = memberTickets(db, memberId, ticketId);
  if (!ticket) throw new HttpError(404, "找不到票券。");
  return ticket;
}

export function adminRedemptions(db: Db): AdminRedemption[] {
  return db.transaction(() => {
    const displayTime = getDisplayTime(db);
    const rows = db.prepare(
      `SELECT r.id AS redemptionId, t.id AS ticketId, t.code, r.member_id AS memberId, b.name AS brandName,
              r.item_name AS itemName, r.points_spent AS pointsSpent, t.status, t.expires_on AS expiresOn, r.at,
              u.at AS usedAt, us.name AS usedStoreName, og.id AS openGiftId,
              cg.to_member_id AS toMemberId, cg.closed_at AS claimedAt
       FROM redemptions r JOIN tickets t ON t.redemption_id = r.id JOIN brands b ON b.id = r.brand_id
       LEFT JOIN ticket_uses u ON u.ticket_id = t.id LEFT JOIN stores us ON us.id = u.store_id
       LEFT JOIN ticket_gifts og ON ${OPEN_GIFT}
       LEFT JOIN ticket_gifts cg ON cg.ticket_id = t.id AND cg.status = 'claimed'
       ORDER BY r.at DESC, r.id DESC`,
    ).all({ displayTime }) as (Omit<AdminRedemption, "status" | "gift"> & {
      status: StoredTicketStatus; expiresOn: string | null; openGiftId: string | null; toMemberId: string | null; claimedAt: string;
    })[];
    return rows.map(({ status, expiresOn, openGiftId, toMemberId, claimedAt, ...row }) => ({
      ...row, status: ticketStatus(status, expiresOn, displayTime.slice(0, 10), openGiftId !== null),
      gift: toMemberId ? { toMemberId, at: claimedAt } : null,
    }));
  })();
}

/** 門市核銷：依票券編號找票券，在同一個交易內檢查資格、寫入核銷紀錄並把票券改為已使用。 */
export function useTicket(db: Db, code: string, storeId: string): TicketUseResult {
  return db.transaction(() => {
    const store = db.prepare("SELECT id, name FROM stores WHERE id = ?").get(storeId) as { id: string; name: string } | undefined;
    if (!store) throw new HttpError(404, "找不到門市。");
    const ticket = db.prepare(
      `SELECT t.id, t.status, t.expires_on AS expiresOn, r.brand_id AS brandId, r.item_id AS itemId,
              EXISTS (SELECT 1 FROM ticket_gifts og WHERE ${OPEN_GIFT}) AS gifting
       FROM tickets t JOIN redemptions r ON r.id = t.redemption_id WHERE t.code = @code`,
    ).get({ code, displayTime: getDisplayTime(db) }) as
      { id: string; status: StoredTicketStatus; expiresOn: string | null; brandId: string; itemId: string; gifting: 0 | 1 } | undefined;
    if (!ticket) throw new HttpError(404, "找不到票券。");
    const ticketId = ticket.id;
    const reason = ticketUseRejection(
      { ...ticket, gifting: ticket.gifting === 1, stores: ticketStores(db, ticketId) }, storeId, displayDate(db),
    );
    if (reason) {
      const message = ticketUseRejectionLabels[reason];
      throw new HttpError(409, message, [{ code: reason, message }]);
    }
    const usedAt = wallClock();
    db.prepare("INSERT INTO ticket_uses (id, ticket_id, store_id, at, display_time) VALUES (?, ?, ?, ?, ?)")
      .run(randomUUID(), ticketId, storeId, usedAt, getDisplayTime(db));
    db.prepare("UPDATE tickets SET status = 'used' WHERE id = ? AND status = 'unused'").run(ticketId);
    const merchantBonus = demoMerchantBonus(ticket.itemId);
    return { ticketId, status: "used" as const, usedAt, store, ...(merchantBonus ? { merchantBonus } : {}) };
  }).immediate();
}

export function storeOptions(db: Db): { id: string; name: string; brandName: string }[] {
  return db.prepare(
    `SELECT s.id, s.name, b.name AS brandName FROM stores s JOIN brands b ON b.id = s.brand_id ORDER BY s.id`,
  ).all() as { id: string; name: string; brandName: string }[];
}
