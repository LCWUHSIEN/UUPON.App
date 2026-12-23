export const REDEMPTION_SOURCE = "redemption";

export const redemptionKindLabels = { product: "商品", coupon: "優惠券" } as const;
export const ticketStatusLabels = { unused: "未使用", used: "已使用", expired: "失效" } as const;

export type RedemptionKind = keyof typeof redemptionKindLabels;
export type StoredTicketStatus = "unused" | "used";
export type TicketStatus = keyof typeof ticketStatusLabels;

interface NamedLink {
  id: string;
  name: string;
}

interface ApplicableStore extends NamedLink {
  brandId: string;
}

export interface RedemptionItem {
  id: string;
  kind: RedemptionKind;
  title: string;
  description: string;
  pointCost: number;
  expiresOn: string | null;
  /** 上傳的商品圖網址；沒有上傳時是 null */
  photoUrl: string | null;
  brand: NamedLink & { logoUrl: string | null };
  stores: ApplicableStore[];
}

export interface RedemptionRequest {
  itemId: string;
  requestId: string;
  expectedPoints: number;
}

export interface RedemptionResult {
  redemptionId: string;
  ticketId: string;
  pointTransactionId: string;
  pointsSpent: number;
  balance: number;
  replayed: boolean;
}

export interface MemberTicket {
  id: string;
  redemptionId: string;
  itemId: string;
  title: string;
  brand: NamedLink;
  stores: ApplicableStore[];
  status: TicketStatus;
  expiresOn: string | null;
  pointsSpent: number;
  at: string;
  usedAt: string | null;
  usedStore: NamedLink | null;
}

export interface TicketUseResult {
  ticketId: string;
  status: "used";
  usedAt: string;
  store: NamedLink;
}

export interface AdminRedemption {
  redemptionId: string;
  ticketId: string;
  memberId: string;
  brandName: string;
  itemName: string;
  pointsSpent: number;
  status: TicketStatus;
  at: string;
  usedAt: string | null;
  usedStoreName: string | null;
}

type Offer = Pick<RedemptionItem, "pointCost" | "expiresOn" | "stores"> & { brand: NamedLink; active: boolean };

export const redemptionRejectionLabels = {
  "item-unavailable": "此項目目前無法兌換。",
  "cost-changed": "所需點數已變更，請重新確認。",
  "insufficient-points": "兌換未成立，點數不足。",
  "request-conflict": "此請求編號已用於不同的兌換。",
} as const;

export const ticketUseRejectionLabels = {
  "ticket-used": "此票券已使用，無法再次核銷。",
  "ticket-expired": "此票券已失效，無法核銷。",
  "store-not-applicable": "此票券不適用於本門市。",
} as const;

function isExpired(expiresOn: string | null, today: string): boolean {
  return expiresOn !== null && today > expiresOn;
}

export function ticketStatus(status: StoredTicketStatus, expiresOn: string | null, today: string): TicketStatus {
  return status === "unused" && isExpired(expiresOn, today) ? "expired" : status;
}

export function isRedemptionItemAvailable(item: Offer, today: string): boolean {
  return item.active
    && Number.isSafeInteger(item.pointCost) && item.pointCost > 0
    && item.stores.length > 0 && item.stores.every((store) => store.brandId === item.brand.id)
    && !isExpired(item.expiresOn, today);
}

/** 兌換還差多少點；點數足夠時是 0。 */
export function pointsShortfall(pointCost: number, balance: number): number {
  return Math.max(0, pointCost - balance);
}

const POPULAR_ITEM_LIMIT = 4;

/** 首頁的熱門兌換商品：兌換次數多的在前，次數相同時維持商城的順序。 */
export function popularItems<T extends { id: string }>(items: readonly T[], redemptionCounts: ReadonlyMap<string, number>): T[] {
  const count = (item: T) => redemptionCounts.get(item.id) ?? 0;
  return [...items].sort((a, b) => count(b) - count(a)).slice(0, POPULAR_ITEM_LIMIT);
}

export function redemptionRejection(item: Offer, today: string, expectedPoints: number, balance: number):
keyof typeof redemptionRejectionLabels | null {
  if (!isRedemptionItemAvailable(item, today)) return "item-unavailable";
  if (item.pointCost !== expectedPoints) return "cost-changed";
  if (pointsShortfall(item.pointCost, balance) > 0) return "insufficient-points";
  return null;
}

export function ticketUseRejection(
  ticket: { status: StoredTicketStatus; expiresOn: string | null; brandId: string; stores: readonly Pick<ApplicableStore, "id" | "brandId">[] },
  storeId: string,
  today: string,
): keyof typeof ticketUseRejectionLabels | null {
  if (ticket.status === "used") return "ticket-used";
  if (isExpired(ticket.expiresOn, today)) return "ticket-expired";
  if (!ticket.stores.some((s) => s.id === storeId && s.brandId === ticket.brandId)) return "store-not-applicable";
  return null;
}
