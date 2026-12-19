import { isOpenAt, type WeeklyHours } from "./hours";

/** 折抵搜尋的測試位置：模擬會員目前所在的地點 */
export const testLocations = [
  { id: "xinyi", name: "信義區（松仁路附近）", lat: 25.0360, lng: 121.5650 },
  { id: "daan", name: "大安區（復興南路附近）", lat: 25.0335, lng: 121.5430 },
  { id: "zhongshan", name: "中山區（南京東路附近）", lat: 25.0520, lng: 121.5330 },
] as const;
export type TestLocationId = (typeof testLocations)[number]["id"];

/** 搜尋範圍（公里） */
export const radiusOptions = [1, 3, 5, 10] as const;
export const DEFAULT_RADIUS_KM = 3;

export const searchStatusLabels = {
  "now-available": "現在可用",
  "needs-ticket": "需先兌券",
  "store-closed": "門市打烊中",
} as const;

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

/** 目前可以兌換的優惠（兌換項目）及其適用門市 */
export interface SearchOffer {
  itemId: string;
  title: string;
  kind: "product" | "coupon";
  pointCost: number;
  description: string;
  brand: SearchBrand;
  stores: SearchStore[];
}

/** 會員持有的票券，門市為發券當下的適用門市快照 */
export interface SearchTicket {
  id: string;
  itemId: string;
  status: "unused" | "used" | "expired";
  title: string;
  kind: "product" | "coupon";
  brand: SearchBrand;
  stores: SearchStore[];
}

export interface SearchInput {
  keyword: string;
  location: { lat: number; lng: number };
  radiusKm: number;
  /** 展示時間（YYYY-MM-DDTHH:MM） */
  displayTime: string;
  balance: number;
  offers: SearchOffer[];
  tickets: SearchTicket[];
}

export type SearchStatus = "now-available" | "needs-ticket" | "store-closed";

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
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

const statusRank = (r: SearchResult) =>
  r.status === "now-available" ? 0 : r.status === "needs-ticket" ? (r.pointsShort === 0 ? 1 : 2) : 3;

function keywordTerms(keyword: string): string[] {
  return keyword.toLowerCase().split(/\s+/).filter(Boolean);
}

interface OfferText {
  title: string;
  kind: "product" | "coupon";
  brand: SearchBrand;
  description?: string;
}

const kindText = { product: "商品", coupon: "優惠券" } as const;

function matches(terms: string[], offer: OfferText, store: SearchStore): boolean {
  const text = [offer.title, offer.description ?? "", offer.brand.name, offer.brand.categoryName,
    kindText[offer.kind], store.name, store.address].join(" ").toLowerCase();
  return terms.every((term) => text.includes(term));
}

export function searchOffers(input: SearchInput): SearchResult[] {
  const results = new Map<string, SearchResult>();
  const terms = keywordTerms(input.keyword);
  const key = (itemId: string, storeId: string) => `${itemId}|${storeId}`;
  /** 在範圍內且符合關鍵字的門市，回傳顯示用資料；否則回傳 null */
  const storeView = (offer: OfferText, store: SearchStore) => {
    if (store.lat === null || store.lng === null || !matches(terms, offer, store)) return null;
    const d = distanceKm(input.location, { lat: store.lat, lng: store.lng });
    if (d > input.radiusKm) return null;
    return {
      id: store.id, name: store.name, address: store.address,
      openNow: isOpenAt(store.hours, input.displayTime), distanceKm: Math.round(d * 100) / 100,
    };
  };

  // 已持有、未使用且未過期的票券：只在票券的適用門市、且門市仍屬於發券品牌時有效
  for (const t of input.tickets) {
    if (t.status !== "unused") continue;
    for (const store of t.stores) {
      if (store.brandId !== t.brand.id) continue;
      const view = storeView(t, store);
      if (!view) continue;
      results.set(key(t.itemId, store.id), {
        itemId: t.itemId, title: t.title, status: view.openNow ? "now-available" : "store-closed",
        pointsShort: 0, ticketId: t.id, store: view, brand: { id: t.brand.id, name: t.brand.name },
      });
    }
  }

  // 尚未持有票券、但目前可以兌換的優惠
  for (const offer of input.offers) {
    for (const store of offer.stores) {
      if (store.brandId !== offer.brand.id || results.has(key(offer.itemId, store.id))) continue;
      const view = storeView(offer, store);
      if (!view) continue;
      results.set(key(offer.itemId, store.id), {
        itemId: offer.itemId, title: offer.title, status: "needs-ticket",
        pointsShort: Math.max(0, offer.pointCost - input.balance), ticketId: null, store: view,
        brand: { id: offer.brand.id, name: offer.brand.name },
      });
    }
  }
  return [...results.values()].sort((a, b) =>
    statusRank(a) - statusRank(b) || a.store.distanceKm - b.store.distanceKm
    || a.itemId.localeCompare(b.itemId) || a.store.id.localeCompare(b.store.id));
}
