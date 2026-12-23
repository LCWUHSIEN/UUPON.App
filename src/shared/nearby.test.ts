import { describe, expect, it } from "vitest";
import { nearestOffers } from "./nearby";
import type { SearchResult } from "./search";

const result = (itemId: string, storeId: string, km: number, extra: Partial<SearchResult> = {}): SearchResult => ({
  itemId, title: itemId, status: "needs-ticket", pointsShort: 0, ticketId: null,
  store: { id: storeId, name: storeId, address: "", openNow: true, distanceKm: km },
  brand: { id: "b", name: "b" }, ...extra,
});
const ids = (list: SearchResult[]) => list.map((r) => `${r.itemId}@${r.store.id}`);

describe("附近可兌換", () => {
  it("同一個商品只列最近的門市", () => {
    expect(ids(nearestOffers([result("latte", "far", 3), result("latte", "near", 0.5), result("latte", "mid", 1)]))).toEqual(["latte@near"]);
  });

  it("點數足夠或已有票券的排在前面，再由近到遠", () => {
    expect(ids(nearestOffers([
      result("short-near", "a", 0.1, { pointsShort: 10 }),
      result("enough-far", "b", 5),
      result("held", "c", 2, { status: "now-available", ticketId: "t1" }),
      result("short-far", "d", 9, { pointsShort: 1 }),
    ]))).toEqual(["held@c", "enough-far@b", "short-near@a", "short-far@d"]);
  });
});
