import { describe, expect, it } from "vitest";
import { redemptionRejection, ticketStatus } from "./redemption";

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
  });
});
