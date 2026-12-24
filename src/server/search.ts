import type { WeeklyHours } from "../shared/hours";
import { NEARBY_RADIUS_KM, nearestOffers, type NearbyResponse } from "../shared/nearby";
import { searchIntentSchema, type aiSearchQuerySchema, type nearbySchema, type searchQuerySchema } from "../shared/schemas";
import type { z } from "zod";
import {
  intentHasCriteria,
  searchOffers,
  testLocations,
  type SearchIntent,
  type SearchOffer,
  type SearchStore,
  type SearchTicket,
} from "../shared/search";
import type { Db } from "./db";
import { pointBalance } from "./points";
import { memberTickets, redemptionItems } from "./redemptions";
import type { SearchIntentProvider } from "./ai/search-intent";
import { AiError, failAi, invalidOutput, simulatedFailure } from "./ai/failure";
import { getAiFailure, getDisplayTime } from "./settings";

interface StoreRow {
  id: string;
  brandId: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  hours: string;
}

/** 測試位置的編號，或會員手機的座標 */
type Location = z.infer<typeof nearbySchema>["location"];
export type SearchQuery = Omit<z.infer<typeof searchQuerySchema>, "location"> & { location: Location };
export type AiSearchQuery = Omit<z.infer<typeof aiSearchQuerySchema>, "location"> & { location: Location };

function resolveLocation(location: Location) {
  if (typeof location === "object") return { id: "me", name: "我的位置", ...location };
  return testLocations.find((l) => l.id === location) ?? testLocations[0];
}

/** 會員的關鍵字折抵搜尋：收集目前可兌換的優惠、會員持有的票券與點數，交給共用規則判定。 */
/** category：AI 搜尋的結構化類別條件；關鍵字搜尋不使用 */
export function memberSearch(db: Db, memberId: string, query: SearchQuery, category: string | null = null) {
  return db.transaction(() => {
    const location = resolveLocation(query.location);
    const stores = new Map(
      (db.prepare("SELECT id, brand_id AS brandId, name, address, lat, lng, hours FROM stores").all() as StoreRow[])
        .map((r): [string, SearchStore] => [r.id, { ...r, hours: JSON.parse(r.hours) as WeeklyHours }]),
    );
    const categoryOf = new Map(
      (db.prepare("SELECT b.id, c.name FROM brands b JOIN categories c ON c.id = b.category_id").all() as
        { id: string; name: string }[]).map((r) => [r.id, r.name]),
    );
    // 票券可能對應已停售的項目，種類與產品說明仍從項目本身取得
    const itemInfo = new Map(
      (db.prepare(
        "SELECT i.id, i.kind, p.description FROM redemption_items i JOIN products p ON p.id = i.product_id",
      ).all() as { id: string; kind: SearchOffer["kind"]; description: string }[]).map((r) => [r.id, r]),
    );
    const resolve = (ids: { id: string }[]) => ids.map((s) => stores.get(s.id)).filter((s): s is SearchStore => !!s);
    const brandOf = (b: { id: string; name: string }) => ({ ...b, categoryName: categoryOf.get(b.id) ?? "" });

    const offers: SearchOffer[] = redemptionItems(db, undefined).map((item) => ({
      itemId: item.id, title: item.title, kind: item.kind, pointCost: item.pointCost, description: item.description,
      brand: brandOf(item.brand), stores: resolve(item.stores),
    }));
    const tickets: SearchTicket[] = memberTickets(db, memberId).map((t) => ({
      id: t.id, itemId: t.itemId, status: t.status, title: t.title,
      kind: itemInfo.get(t.itemId)?.kind ?? "coupon", description: itemInfo.get(t.itemId)?.description ?? "",
      brand: brandOf(t.brand), stores: resolve(t.stores),
    }));
    const balance = pointBalance(db, memberId);
    const displayTime = getDisplayTime(db);
    const results = searchOffers({
      keyword: query.q, category, location, radiusKm: query.radius, displayTime, balance, offers, tickets,
    });
    return { location: { id: location.id, name: location.name }, radiusKm: query.radius, keyword: query.q, displayTime, balance, results };
  })();
}

async function parseQuestion(db: Db, provider: SearchIntentProvider, question: string): Promise<SearchIntent> {
  try {
    if (getAiFailure(db)) throw simulatedFailure();
    const categories = db.prepare("SELECT name FROM categories ORDER BY sort_order").pluck().all() as string[];
    const parsed = searchIntentSchema.safeParse(await provider.parse(question, { categories }));
    if (!parsed.success) throw invalidOutput(parsed.error);
    if (parsed.data.category !== null && !categories.includes(parsed.data.category)) {
      throw new AiError("invalid-output", "category：不是既有的品牌類別");
    }
    return parsed.data;
  } catch (error) {
    failAi(db, error, { source: "ai-search", provider: provider.name, reasonFor: "member", message: "AI 搜尋暫時無法使用，請改用關鍵字搜尋。" });
  }
}

/** AI 搜尋：AI 把問句轉成搜尋條件，資格仍交給同一套規則判定。AI 失敗時丟出 503。 */
export async function memberAiSearch(
  db: Db, memberId: string, provider: SearchIntentProvider,
  query: AiSearchQuery,
) {
  const intent = await parseQuestion(db, provider, query.question);
  const understood = intentHasCriteria(intent);
  const ai = { provider: provider.name, simulated: provider.simulated, question: query.question, understood, intent };
  const { question: _question, ...where } = query;
  const search = memberSearch(db, memberId, { ...where, q: intent.keywords.join(" ") }, intent.category);
  // 沒有認得任何條件時，不把範圍內的全部優惠當成答案
  return { ...search, ai, results: understood ? search.results : [] };
}

/** 附近可兌換：同一套搜尋規則，整理成每個商品一筆。商城已經沒有的項目不列出，持有的票券在「我的票券」。 */
export async function memberNearby(
  db: Db, memberId: string, provider: SearchIntentProvider, { location, mode, text }: z.infer<typeof nearbySchema>,
): Promise<NearbyResponse> {
  const where = { location, radius: NEARBY_RADIUS_KM };
  const search = mode === "ai"
    ? await memberAiSearch(db, memberId, provider, { ...where, question: text })
    : { ...memberSearch(db, memberId, { ...where, q: text }), ai: null };
  const items = new Map(redemptionItems(db, undefined).map((item) => [item.id, item]));
  return {
    location: search.location,
    radiusKm: search.radiusKm,
    balance: search.balance,
    ai: search.ai,
    offers: nearestOffers(search.results).flatMap(({ itemId, store, pointsShort, ticketId }) => {
      const item = items.get(itemId);
      return item ? [{ item, store, pointsShort, ticketId }] : [];
    }),
  };
}
