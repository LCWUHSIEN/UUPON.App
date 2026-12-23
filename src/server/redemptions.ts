import { randomUUID } from "node:crypto";
import {
  isRedemptionItemAvailable,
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
import type { Db } from "./db";
import { HttpError } from "./errors";
import { imageUrl } from "./images";
import { appendPointTransaction, pointBalance } from "./points";
import { displayDate, wallClock } from "./settings";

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
      db.prepare("INSERT INTO tickets (id, redemption_id, expires_on) VALUES (?, ?, ?)").run(ticketId, redemptionId, item.expiresOn);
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

interface TicketRow extends Omit<MemberTicket, "brand" | "stores" | "status" | "usedStore"> {
  brandId: string;
  brandName: string;
  usedStoreId: string | null;
  usedStoreName: string | null;
  status: StoredTicketStatus;
}

export function memberTickets(db: Db, memberId: string, ticketId?: string): MemberTicket[] {
  return db.transaction(() => {
    const today = displayDate(db);
    const rows = db.prepare(
      `SELECT t.id, t.status, t.expires_on AS expiresOn, r.id AS redemptionId, r.item_id AS itemId, r.item_name AS title,
              r.points_spent AS pointsSpent, r.at, b.id AS brandId, b.name AS brandName,
              u.at AS usedAt, u.store_id AS usedStoreId, us.name AS usedStoreName
       FROM tickets t JOIN redemptions r ON r.id = t.redemption_id JOIN brands b ON b.id = r.brand_id
       LEFT JOIN ticket_uses u ON u.ticket_id = t.id LEFT JOIN stores us ON us.id = u.store_id
       WHERE r.member_id = ? AND (? IS NULL OR t.id = ?) ORDER BY r.at DESC, r.id DESC`,
    ).all(memberId, ticketId ?? null, ticketId ?? null) as TicketRow[];
    const stores = db.prepare(
      `SELECT s.id, s.name, s.brand_id AS brandId FROM ticket_stores m JOIN stores s ON s.id = m.store_id
       WHERE m.ticket_id = ? ORDER BY s.id`,
    );
    return rows.map(({ brandId, brandName, status, usedStoreId, usedStoreName, ...ticket }) => ({
      ...ticket, brand: { id: brandId, name: brandName },
      usedStore: usedStoreId && usedStoreName ? { id: usedStoreId, name: usedStoreName } : null,
      status: ticketStatus(status, ticket.expiresOn, today),
      stores: stores.all(ticket.id) as MemberTicket["stores"],
    }));
  })();
}

export function adminRedemptions(db: Db): AdminRedemption[] {
  return db.transaction(() => {
    const today = displayDate(db);
    const rows = db.prepare(
      `SELECT r.id AS redemptionId, t.id AS ticketId, r.member_id AS memberId, b.name AS brandName,
              r.item_name AS itemName, r.points_spent AS pointsSpent, t.status, t.expires_on AS expiresOn, r.at,
              u.at AS usedAt, us.name AS usedStoreName
       FROM redemptions r JOIN tickets t ON t.redemption_id = r.id JOIN brands b ON b.id = r.brand_id
       LEFT JOIN ticket_uses u ON u.ticket_id = t.id LEFT JOIN stores us ON us.id = u.store_id
       ORDER BY r.at DESC, r.id DESC`,
    ).all() as (Omit<AdminRedemption, "status"> & { status: StoredTicketStatus; expiresOn: string | null })[];
    return rows.map(({ status, expiresOn, ...row }) => ({ ...row, status: ticketStatus(status, expiresOn, today) }));
  })();
}

/** 門市核銷：在同一個交易內檢查資格、寫入核銷紀錄並把票券改為已使用。 */
export function useTicket(db: Db, ticketId: string, storeId: string): TicketUseResult {
  return db.transaction(() => {
    const store = db.prepare("SELECT id, name FROM stores WHERE id = ?").get(storeId) as { id: string; name: string } | undefined;
    if (!store) throw new HttpError(404, "找不到門市。");
    const ticket = db.prepare(
      `SELECT t.status, t.expires_on AS expiresOn, r.brand_id AS brandId
       FROM tickets t JOIN redemptions r ON r.id = t.redemption_id WHERE t.id = ?`,
    )
      .get(ticketId) as { status: StoredTicketStatus; expiresOn: string | null; brandId: string } | undefined;
    if (!ticket) throw new HttpError(404, "找不到票券。");
    const stores = db.prepare(
      `SELECT s.id, s.brand_id AS brandId FROM ticket_stores m JOIN stores s ON s.id = m.store_id
       WHERE m.ticket_id = ?`,
    ).all(ticketId) as { id: string; brandId: string }[];
    const code = ticketUseRejection({ ...ticket, stores }, storeId, displayDate(db));
    if (code) {
      const message = ticketUseRejectionLabels[code];
      throw new HttpError(409, message, [{ code, message }]);
    }
    const usedAt = wallClock();
    db.prepare("INSERT INTO ticket_uses (id, ticket_id, store_id, at) VALUES (?, ?, ?, ?)")
      .run(randomUUID(), ticketId, storeId, usedAt);
    db.prepare("UPDATE tickets SET status = 'used' WHERE id = ? AND status = 'unused'").run(ticketId);
    return { ticketId, status: "used" as const, usedAt, store };
  }).immediate();
}

export function storeOptions(db: Db): { id: string; name: string; brandName: string }[] {
  return db.prepare(
    `SELECT s.id, s.name, b.name AS brandName FROM stores s JOIN brands b ON b.id = s.brand_id ORDER BY s.id`,
  ).all() as { id: string; name: string; brandName: string }[];
}
