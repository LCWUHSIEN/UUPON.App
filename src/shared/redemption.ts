export const REDEMPTION_SOURCE = "redemption";

export const redemptionKindLabels = { product: "商品", coupon: "優惠券" } as const;
export const ticketStatusLabels = { unused: "未使用", gifting: "贈送中", used: "已使用", expired: "失效" } as const;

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
  /** 出示給門市核銷的票券編號；好友領取後會換新 */
  code: string;
  /** 兌換扣除的點數；好友送的票券不顯示，是 null */
  pointsSpent: number | null;
  /** 取得時間：兌換或領取 */
  at: string;
  usedAt: string | null;
  usedStore: NamedLink | null;
  /** 等待好友領取的贈送；沒有時是 null */
  gift: { token: string; message: string; expiresAt: string } | null;
  /** 好友送的票券：贈送者與祝福 */
  received: { from: string; message: string } | null;
}

export interface TicketUseResult {
  ticketId: string;
  status: "used";
  usedAt: string;
  store: NamedLink;
  /** 固定的商家加碼優惠展示；只在成功核銷且品項適用時回傳，不是新票券。 */
  merchantBonus?: string;
}

export interface AdminRedemption {
  redemptionId: string;
  ticketId: string;
  /** 票券編號 */
  code: string;
  memberId: string;
  brandName: string;
  itemName: string;
  pointsSpent: number;
  status: TicketStatus;
  at: string;
  usedAt: string | null;
  usedStoreName: string | null;
  /** 已被領取的贈送；memberId 是兌換的會員，toMemberId 是領取的會員 */
  gift: { toMemberId: string; at: string } | null;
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
  "ticket-gifting": "此票券正在贈送中，收回後才能核銷。",
} as const;

function isExpired(expiresOn: string | null, today: string): boolean {
  return expiresOn !== null && today > expiresOn;
}

export function ticketStatus(status: StoredTicketStatus, expiresOn: string | null, today: string, gifting = false): TicketStatus {
  if (status === "used") return "used";
  if (isExpired(expiresOn, today)) return "expired";
  return gifting ? "gifting" : "unused";
}

const isOffered = (item: Offer): boolean => item.active
  && Number.isSafeInteger(item.pointCost) && item.pointCost > 0
  && item.stores.length > 0 && item.stores.every((store) => store.brandId === item.brand.id);

export function isRedemptionItemAvailable(item: Offer, today: string): boolean {
  return isOffered(item) && !isExpired(item.expiresOn, today);
}

/** 只因為過了兌換期限而不能兌換；停用等其他原因不算 */
export function isRedemptionItemExpired(item: Offer, today: string): boolean {
  return isOffered(item) && isExpired(item.expiresOn, today);
}

/** 兌換還差多少點；點數足夠時是 0。 */
export function pointsShortfall(pointCost: number, balance: number): number {
  return Math.max(0, pointCost - balance);
}

const POPULAR_ITEM_LIMIT = 3;

/** 首頁的熱門兌點商品：兌換次數多的在前，次數相同時維持商城的順序。 */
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
  ticket: { status: StoredTicketStatus; expiresOn: string | null; gifting: boolean; brandId: string; stores: readonly Pick<ApplicableStore, "id" | "brandId">[] },
  storeId: string,
  today: string,
): keyof typeof ticketUseRejectionLabels | null {
  if (ticket.status === "used") return "ticket-used";
  if (isExpired(ticket.expiresOn, today)) return "ticket-expired";
  if (ticket.gifting) return "ticket-gifting";
  if (!ticket.stores.some((s) => s.id === storeId && s.brandId === ticket.brandId)) return "store-not-applicable";
  return null;
}

/** 模擬核銷時帶入的門市：會員不用選，取第一家適用門市；沒有適用門市時是 undefined */
export const demoRedeemStore = <T extends NamedLink>(stores: readonly T[]): T | undefined => stores[0];

/** #58：只供首版虛構品牌核銷後的加碼優惠展示。正式優惠須由企業提供，不在此規則中。 */
export function demoMerchantBonus(itemId: string): string | null {
  return itemId === "redemption-cloudbean-latte" ? "同次消費加購甜點現折 NT$20" : null;
}

/** 未使用只預告；有成功核銷紀錄才展示當次優惠已解鎖。不核發新券、不扣點。 */
export function merchantBonusForTicket(ticket: Pick<MemberTicket, "itemId" | "status" | "usedAt" | "usedStore">): { offer: string; unlocked: boolean } | null {
  const offer = demoMerchantBonus(ticket.itemId);
  if (!offer) return null;
  if (ticket.status === "unused") return { offer, unlocked: false };
  if (ticket.status === "used" && ticket.usedAt && ticket.usedStore) return { offer, unlocked: true };
  return null;
}
