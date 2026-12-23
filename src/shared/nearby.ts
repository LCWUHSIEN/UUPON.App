import type { RedemptionItem } from "./redemption";
import type { SearchIntent, SearchResult } from "./search";

/** 附近可兌換固定的搜尋範圍（公里） */
export const NEARBY_RADIUS_KM = 10;

/** 一項商品與離會員最近的適用門市 */
export interface NearbyOffer extends Pick<SearchResult, "store" | "pointsShort" | "ticketId"> {
  item: RedemptionItem;
}

export interface NearbyResponse {
  location: { id: string; name: string };
  radiusKm: number;
  balance: number;
  /** 用 AI 搜尋時，AI 對問句的理解 */
  ai: { simulated: boolean; understood: boolean; intent: SearchIntent } | null;
  offers: NearbyOffer[];
}

/**
 * 附近可兌換的清單：每個商品只留最近的適用門市。
 * 會員現在就能行動的（點數足夠或已有票券）在前，其餘在後，各自由近到遠。
 */
export function nearestOffers(results: SearchResult[]): SearchResult[] {
  const nearest = new Map<string, SearchResult>();
  for (const r of results) {
    const kept = nearest.get(r.itemId);
    if (!kept || r.store.distanceKm < kept.store.distanceKm) nearest.set(r.itemId, r);
  }
  return [...nearest.values()].sort((a, b) =>
    Number(a.pointsShort > 0) - Number(b.pointsShort > 0)
    || a.store.distanceKm - b.store.distanceKm || a.itemId.localeCompare(b.itemId));
}
