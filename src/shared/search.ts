import { isOpenAt, type WeeklyHours } from "./hours";
import { redemptionKindLabels, type RedemptionKind, type TicketStatus } from "./redemption";

/** 折抵搜尋的測試位置：模擬會員目前所在的地點 */
export const testLocations = [
  { id: "xinyi", name: "信義區（松仁路附近）", lat: 25.0360, lng: 121.5650 },
  { id: "daan", name: "大安區（復興南路附近）", lat: 25.0335, lng: 121.5430 },
  { id: "zhongshan", name: "中山區（南京東路附近）", lat: 25.0520, lng: 121.5330 },
] as const;
export type TestLocationId = (typeof testLocations)[number]["id"];
export const DEFAULT_LOCATION_ID: TestLocationId = "xinyi";

/** 搜尋範圍（公里） */
export const radiusOptions = [1, 3, 5, 10] as const;
export const DEFAULT_RADIUS_KM = 3;

export type SearchStatus = "now-available" | "needs-ticket" | "store-closed";
export const searchStatusLabels: Record<SearchStatus, string> = {
  "now-available": "現在可用",
  "needs-ticket": "需先兌券",
  "store-closed": "門市打烊中",
};

export interface SearchStore {
  id: string;
  name: string;
  address: string;
  brandId: string;
  lat: number | null;
  lng: number | null;
  hours: WeeklyHours;
}

interface SearchBrand {
  id: string;
  name: string;
  categoryName: string;
}

/** 優惠與票券共有的內容：關鍵字比對與結果顯示都用這些欄位 */
interface OfferContent {
  itemId: string;
  title: string;
  kind: RedemptionKind;
  description: string;
  brand: SearchBrand;
  stores: SearchStore[];
}

/** 目前可以兌換的優惠（兌換項目），門市來自目前的適用門市 */
export interface SearchOffer extends OfferContent {
  pointCost: number;
}

/** 會員持有的票券，內容為發券當下的快照（名稱、適用門市） */
export interface SearchTicket extends OfferContent {
  id: string;
  status: TicketStatus;
}

export interface SearchInput {
  keyword: string;
  /** 品牌類別名稱；省略或 null 表示不限。AI 搜尋用結構化的類別，不靠猜關鍵字 */
  category?: string | null;
  location: { lat: number; lng: number };
  radiusKm: number;
  /** 展示時間（YYYY-MM-DDTHH:MM） */
  displayTime: string;
  balance: number;
  offers: SearchOffer[];
  tickets: SearchTicket[];
}

/** AI 搜尋的條件：類別與關鍵字（格式由 searchIntentSchema 檢查） */
export interface SearchIntent {
  category: string | null;
  keywords: string[];
}

/** AI 至少認得一個條件，才算理解問句；沒有條件時不能把範圍內的全部優惠當成答案 */
export function intentHasCriteria(intent: SearchIntent): boolean {
  return intent.category !== null || intent.keywords.length > 0;
}

export interface SearchResult {
  itemId: string;
  title: string;
  status: SearchStatus;
  /** 需先兌券時還差的點數；其他狀態為 0 */
  pointsShort: number;
  /** 現在可用或門市打烊中時，對應的票券 */
  ticketId: string | null;
  store: { id: string; name: string; address: string; openNow: boolean; distanceKm: number };
  brand: { id: string; name: string };
}

const EARTH_RADIUS_KM = 6371;

/** 兩點間的球面距離（公里） */
function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

function matchesKeyword(terms: string[], content: OfferContent, store: SearchStore): boolean {
  const text = [content.title, content.description, content.brand.name, content.brand.categoryName,
    redemptionKindLabels[content.kind], store.name, store.address].join(" ").toLowerCase();
  return terms.every((term) => text.includes(term));
}

/** 排序：現在可用 → 點數足夠的需先兌券 → 點數不足的需先兌券 → 門市打烊中 */
function rank(r: SearchResult): number {
  if (r.status === "needs-ticket") return r.pointsShort === 0 ? 1 : 2;
  return r.status === "now-available" ? 0 : 3;
}

/**
 * 折抵搜尋的判定規則。每一筆結果是「一個優惠 × 一間適用門市」。
 * 關鍵字比對以目前商城的優惠內容為準；優惠已不在商城時，改用票券的快照。
 */
export function searchOffers(input: SearchInput): SearchResult[] {
  const terms = input.keyword.toLowerCase().split(/\s+/).filter(Boolean);
  const offers = new Map(input.offers.map((o) => [o.itemId, o]));
  const usableTickets = input.tickets.filter((t) => t.status === "unused");
  const itemIds = new Set([...offers.keys(), ...usableTickets.map((t) => t.itemId)]);
  const results: SearchResult[] = [];

  for (const itemId of itemIds) {
    const offer = offers.get(itemId);
    const tickets = usableTickets.filter((t) => t.itemId === itemId);
    const content: OfferContent = offer ?? tickets[0];
    if (input.category && content.brand.categoryName !== input.category) continue;
    // 可兌換的門市（目前商城）與持券可用的門市（票券快照），都必須仍屬於該品牌
    const redeemableAt = new Set(offer?.stores.filter((s) => s.brandId === offer.brand.id).map((s) => s.id));
    const ticketAt = (storeId: string) =>
      tickets.find((t) => t.stores.some((s) => s.id === storeId && s.brandId === t.brand.id));
    const stores = new Map([...(offer?.stores ?? []), ...tickets.flatMap((t) => t.stores)].map((s) => [s.id, s]));

    for (const store of stores.values()) {
      const held = ticketAt(store.id);
      if (!held && !redeemableAt.has(store.id)) continue;
      if (store.lat === null || store.lng === null || !matchesKeyword(terms, content, store)) continue;
      const distance = distanceKm(input.location, { lat: store.lat, lng: store.lng });
      if (distance > input.radiusKm) continue;
      const openNow = isOpenAt(store.hours, input.displayTime);
      results.push({
        itemId, title: content.title,
        status: held ? (openNow ? "now-available" : "store-closed") : "needs-ticket",
        pointsShort: held || !offer ? 0 : Math.max(0, offer.pointCost - input.balance),
        ticketId: held?.id ?? null,
        store: { id: store.id, name: store.name, address: store.address, openNow, distanceKm: Math.round(distance * 100) / 100 },
        brand: { id: content.brand.id, name: content.brand.name },
      });
    }
  }

  return results.sort((a, b) =>
    rank(a) - rank(b) || Number(b.store.openNow) - Number(a.store.openNow)
    || a.store.distanceKm - b.store.distanceKm || a.itemId.localeCompare(b.itemId) || a.store.id.localeCompare(b.store.id));
}
