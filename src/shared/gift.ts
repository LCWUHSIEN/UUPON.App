import type { MemberTicket, TicketStatus } from "./redemption";

/** 贈送連結的有效天數 */
export const GIFT_LINK_DAYS = 3;
export const GIFT_MESSAGE_MAX = 100;

export type StoredGiftStatus = "pending" | "claimed" | "cancelled" | "expired";

/** 連結期限（展示時間）：3 天後；票券先到期時，以票券到期日當天結束為準 */
export function giftExpiresAt(displayTime: string, ticketExpiresOn: string | null): string {
  const link = new Date(Date.parse(`${displayTime}:00Z`) + GIFT_LINK_DAYS * 86_400_000).toISOString().slice(0, 16);
  const ticket = ticketExpiresOn && `${ticketExpiresOn}T23:59`;
  return ticket && ticket < link ? ticket : link;
}

/** 等待領取：還沒有人領取、沒有收回，也沒有過期 */
export const isGiftOpen = (gift: { status: StoredGiftStatus; expiresAt: string }, displayTime: string) =>
  gift.status === "pending" && displayTime <= gift.expiresAt;

export const giftRejectionLabels = {
  "ticket-not-giftable": "只有未使用、未失效的票券可以送給好友。",
  "ticket-gifting": "這張票券正在贈送中。",
  "ticket-received": "好友送的票券不能再轉送。",
  "gift-own": "這是你送出的票券，不能自己領取。",
  "gift-claimed": "這張票券已經被領取了。",
  "gift-cancelled": "贈送者已收回這張票券。",
  "gift-expired": "這個贈送連結已經過期。",
} as const;
export type GiftRejection = keyof typeof giftRejectionLabels;

export function giftCreateRejection(ticket: { status: TicketStatus; received: boolean }): GiftRejection | null {
  if (ticket.status === "gifting") return "ticket-gifting";
  if (ticket.status !== "unused") return "ticket-not-giftable";
  return ticket.received ? "ticket-received" : null;
}

/** 領取時檢查；ticketUsable 是票券目前仍未使用、未失效，且還在贈送者手上 */
export function giftClaimRejection(
  gift: { status: StoredGiftStatus; expiresAt: string; fromMemberId: string; ticketUsable: boolean },
  memberId: string,
  displayTime: string,
): GiftRejection | null {
  if (gift.status === "claimed") return "gift-claimed";
  if (gift.status === "cancelled") return "gift-cancelled";
  if (!isGiftOpen(gift, displayTime) || !gift.ticketUsable) return "gift-expired";
  return gift.fromMemberId === memberId ? "gift-own" : null;
}

/** 打開贈送連結時看到的內容，不含票券編號 */
export interface GiftPreview {
  title: string;
  brand: MemberTicket["brand"];
  stores: MemberTicket["stores"];
  ticketExpiresOn: string | null;
  from: string;
  message: string;
  expiresAt: string;
  /** 不能領取的原因；可以領取時是 null */
  rejection: GiftRejection | null;
  /** 自己已經領取時，票券的 id */
  claimedTicketId: string | null;
}

/** 已被領取的贈送，給贈送者看 */
export interface SentGift {
  id: string;
  title: string;
  brandName: string;
  to: string;
  message: string;
  claimedAt: string;
}
