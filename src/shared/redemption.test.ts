import { describe, expect, it } from "vitest";
import { demoMerchantBonus, merchantBonusForTicket, pointsShortfall, popularItems, redemptionRejection, ticketStatus, ticketUseRejection } from "./redemption";

const item = {
  active: true, pointCost: 40, expiresOn: "2027-01-31",
  brand: { id: "coffee", name: "雲豆咖啡" },
  stores: [{ id: "xinyi", name: "信義店", brandId: "coffee" }],
};

describe("兌換資格", () => {
  it("到期日當天可用剛好足夠的點數兌換", () => {
    expect(redemptionRejection(item, "2027-01-31", 40, 40)).toBeNull();
  });

  it("只使用目前成本判定確認與餘額", () => {
    expect(redemptionRejection(item, "2027-01-31", 39, 100)).toBe("cost-changed");
    expect(redemptionRejection(item, "2027-01-31", 40, 39)).toBe("insufficient-points");
  });

  it("拒絕過期、停售、無適用門市及跨品牌門市", () => {
    expect(redemptionRejection(item, "2027-02-01", 40, 100)).toBe("item-unavailable");
    for (const blocked of [
      { ...item, active: false },
      { ...item, stores: [] },
      { ...item, stores: [...item.stores, { id: "other", name: "其他門市", brandId: "other" }] },
    ]) {
      expect(redemptionRejection(blocked, "2027-01-31", 40, 100)).toBe("item-unavailable");
    }
  });
});

describe("票券狀態", () => {
  it("以展示日期推算失效，已使用狀態優先", () => {
    expect(ticketStatus("unused", "2027-01-31", "2027-01-31")).toBe("unused");
    expect(ticketStatus("unused", "2027-01-31", "2027-02-01")).toBe("expired");
    expect(ticketStatus("unused", null, "2027-02-01")).toBe("unused");
    expect(ticketStatus("used", "2027-01-31", "2027-02-01")).toBe("used");
    expect(ticketStatus("unused", "2027-01-31", "2027-01-31", true)).toBe("gifting");
    expect(ticketStatus("unused", "2027-01-31", "2027-02-01", true)).toBe("expired");
  });
});

describe("門市核銷資格", () => {
  const ticket = {
    status: "unused" as const, expiresOn: "2027-01-31", gifting: false, brandId: "coffee",
    stores: [{ id: "xinyi", brandId: "coffee" }, { id: "daan", brandId: "bakery" }],
  };

  it("未使用、未失效且門市適用時可核銷，到期日當天仍可核銷", () => {
    expect(ticketUseRejection(ticket, "xinyi", "2027-01-31")).toBeNull();
  });

  it("拒絕已使用、失效與不適用的門市", () => {
    expect(ticketUseRejection({ ...ticket, status: "used" }, "xinyi", "2027-01-01")).toBe("ticket-used");
    expect(ticketUseRejection(ticket, "xinyi", "2027-02-01")).toBe("ticket-expired");
    expect(ticketUseRejection(ticket, "daan", "2027-01-01")).toBe("store-not-applicable");
    expect(ticketUseRejection(ticket, "other", "2027-01-01")).toBe("store-not-applicable");
  });

  it("贈送中的票券不能核銷", () => {
    expect(ticketUseRejection({ ...ticket, gifting: true }, "xinyi", "2027-01-01")).toBe("ticket-gifting");
  });

  it("已使用優先於失效與門市不適用", () => {
    expect(ticketUseRejection({ ...ticket, status: "used" }, "other", "2027-02-01")).toBe("ticket-used");
  });
});

describe("兌換還差的點數", () => {
  it("點數不夠時回傳差額", () => {
    expect(pointsShortfall(40, 0)).toBe(40);
    expect(pointsShortfall(40, 25)).toBe(15);
  });
  it("點數剛好或有剩時是 0", () => {
    expect(pointsShortfall(40, 40)).toBe(0);
    expect(pointsShortfall(40, 90)).toBe(0);
  });
});

describe("熱門兌換商品", () => {
  const items = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

  it("兌換次數多的在前，次數相同時維持原本順序，最多列 4 項", () => {
    const counts = new Map([["c", 2], ["e", 5]]);
    expect(popularItems(items, counts).map((i) => i.id)).toEqual(["e", "c", "a", "b"]);
  });

  it("還沒有人兌換時維持原本順序", () => {
    expect(popularItems(items, new Map()).map((i) => i.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("固定商家加碼優惠（展示）", () => {
  const eligible = "redemption-cloudbean-latte";
  const offer = "同次消費加購甜點現折 NT$20";
  it("只有指定虛構品項有優惠", () => {
    expect(demoMerchantBonus(eligible)).toBe(offer);
    expect(demoMerchantBonus("redemption-cloudbean-beans")).toBeNull();
    expect(demoMerchantBonus("redemption-haoshi-bento")).toBeNull();
  });
  it("未使用只能預告，失效與贈送中不展示", () => {
    const ticket = { itemId: eligible, usedAt: null, usedStore: null };
    expect(merchantBonusForTicket({ ...ticket, status: "unused" })).toEqual({ offer, unlocked: false });
    expect(merchantBonusForTicket({ ...ticket, status: "expired" })).toBeNull();
    expect(merchantBonusForTicket({ ...ticket, status: "gifting" })).toBeNull();
    expect(merchantBonusForTicket({ ...ticket, status: "used" })).toBeNull();
  });
  it("成功核銷後展示優惠資格，不適用的品項即使已核銷也不展示", () => {
    const ticket = { status: "used" as const, usedAt: "2026-12-20T10:00", usedStore: { id: "xinyi", name: "信義店" } };
    expect(merchantBonusForTicket({ ...ticket, itemId: eligible })).toEqual({ offer, unlocked: true });
    expect(merchantBonusForTicket({ ...ticket, itemId: "redemption-cloudbean-beans" })).toBeNull();
  });
});
