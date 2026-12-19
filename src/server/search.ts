import type { WeeklyHours } from "../shared/hours";
import {
  searchOffers,
  testLocations,
  type SearchOffer,
  type SearchStore,
  type SearchTicket,
} from "../shared/search";
import type { Db } from "./db";
import { pointBalance } from "./points";
import { memberTickets, redemptionItems } from "./redemptions";
import { getDisplayTime } from "./settings";

interface StoreRow {
  id: string;
  brandId: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  hours: string;
}

export interface SearchQuery {
  q: string;
  location: string;
  radius: number;
}

/** 會員的關鍵字折抵搜尋：收集目前可兌換的優惠、會員持有的票券與點數，交給共用規則判定。 */
export function memberSearch(db: Db, memberId: string, query: SearchQuery) {
  return db.transaction(() => {
    const location = testLocations.find((l) => l.id === query.location)!;
    const stores = new Map(
      (db.prepare("SELECT id, brand_id AS brandId, name, address, lat, lng, hours FROM stores").all() as StoreRow[])
        .map((r): [string, SearchStore] => [r.id, { ...r, hours: JSON.parse(r.hours) as WeeklyHours }]),
    );
    const categoryOf = new Map(
      (db.prepare("SELECT b.id, c.name FROM brands b JOIN categories c ON c.id = b.category_id").all() as
        { id: string; name: string }[]).map((r) => [r.id, r.name]),
    );
    const kindOf = new Map(
      (db.prepare("SELECT id, kind FROM redemption_items").all() as { id: string; kind: SearchOffer["kind"] }[])
        .map((r) => [r.id, r.kind]),
    );
    const resolve = (ids: { id: string }[]) => ids.map((s) => stores.get(s.id)).filter((s): s is SearchStore => !!s);
    const brandOf = (b: { id: string; name: string }) => ({ ...b, categoryName: categoryOf.get(b.id) ?? "" });

    const offers: SearchOffer[] = redemptionItems(db, undefined).map((item) => ({
      itemId: item.id, title: item.title, kind: item.kind, pointCost: item.pointCost, description: item.description,
      brand: brandOf(item.brand), stores: resolve(item.stores),
    }));
    const tickets: SearchTicket[] = memberTickets(db, memberId).map((t) => ({
      id: t.id, itemId: t.itemId, status: t.status, title: t.title, kind: kindOf.get(t.itemId) ?? "coupon",
      brand: brandOf(t.brand), stores: resolve(t.stores),
    }));
    const balance = pointBalance(db, memberId);
    const displayTime = getDisplayTime(db);
    const results = searchOffers({
      keyword: query.q, location, radiusKm: query.radius, displayTime, balance, offers, tickets,
    });
    return { location: { id: location.id, name: location.name }, radiusKm: query.radius, keyword: query.q, displayTime, balance, results };
  })();
}
