import type { WeeklyHours } from "../shared/hours";
import { searchIntentSchema, type searchQuerySchema } from "../shared/schemas";
import type { z } from "zod";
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
import type { SearchIntentProvider } from "./ai/search-intent";
import { HttpError } from "./errors";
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

export type SearchQuery = z.infer<typeof searchQuerySchema> & { category?: string | null };

/** 會員的關鍵字折抵搜尋：收集目前可兌換的優惠、會員持有的票券與點數，交給共用規則判定。 */
export function memberSearch(db: Db, memberId: string, query: SearchQuery) {
  return db.transaction(() => {
    const location = testLocations.find((l) => l.id === query.location) ?? testLocations[0];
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
      keyword: query.q, category: query.category ?? null, location, radiusKm: query.radius, displayTime, balance, offers, tickets,
    });
    return { location: { id: location.id, name: location.name }, radiusKm: query.radius, keyword: query.q, displayTime, balance, results };
  })();
}

function aiUnavailable(): never {
  const message = "AI 搜尋暫時無法使用，請改用關鍵字搜尋。";
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}

/** AI 問句搜尋：AI 把問句轉成搜尋條件，資格仍交給同一套規則判定。AI 失敗時丟出 503。 */
export async function memberAiSearch(
  db: Db, memberId: string, provider: SearchIntentProvider,
  query: Omit<SearchQuery, "q" | "category"> & { question: string },
) {
  if (getAiFailure(db)) aiUnavailable();
  const categories = db.prepare("SELECT name FROM categories ORDER BY sort_order").pluck().all() as string[];
  let output: unknown;
  try {
    output = await provider.parse(query.question, { categories });
  } catch {
    aiUnavailable();
  }
  const parsed = searchIntentSchema.safeParse(output);
  if (!parsed.success || (parsed.data.category !== null && !categories.includes(parsed.data.category))) aiUnavailable();
  const intent = parsed.data;
  const understood = intent.category !== null || intent.keywords.length > 0;
  const ai = { provider: provider.name ?? "unknown", simulated: provider.simulated ?? false, question: query.question, understood, intent };
  const search = memberSearch(db, memberId, { ...query, q: intent.keywords.join(" "), category: intent.category });
  // 沒有認得任何條件時，不把範圍內的全部優惠當成答案
  return { ...search, ai, results: understood ? search.results : [] };
}
