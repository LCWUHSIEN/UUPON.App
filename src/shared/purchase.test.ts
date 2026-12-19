import { describe, expect, it } from "vitest";
import { verifyPurchase, type PurchaseEvidence } from "./purchase";

const campaign = {
  brandId: "coffee", storeIds: ["xinyi"], templateFields: { minSpend: 150 },
  startDate: "2026-12-20", endDate: "2027-01-31",
};
const evidence: PurchaseEvidence = {
  brandId: "coffee", storeId: "xinyi", storeBrandId: "coffee", amountNtd: 180,
  occurredAt: "2026-12-20T09:30", state: "completed",
};
const now = "2026-12-20T10:00";

describe("指定消費證據", () => {
  it.each([180, 150])("NT$%i 符合條件", (amountNtd) => {
    expect(verifyPurchase(campaign, { ...evidence, amountNtd }, now)).toBe("eligible");
  });
  it.each([
    [{ amountNtd: 100 }, "purchase-spend-insufficient"],
    [{ brandId: "bakery" }, "purchase-brand-mismatch"],
    [{ storeId: "daan" }, "purchase-store-mismatch"],
    [{ storeBrandId: "bakery" }, "purchase-store-mismatch"],
    [{ occurredAt: "2026-12-19T23:59" }, "purchase-outside-period"],
    [{ occurredAt: "2027-02-01T00:00" }, "purchase-outside-period"],
    [{ occurredAt: "2026-12-20T10:01" }, "purchase-future"],
    [{ state: "voided" }, "purchase-not-completed"],
    [{ state: "refunded" }, "purchase-not-completed"],
  ] as const)("拒絕 %j", (change, reason) => {
    expect(verifyPurchase(campaign, { ...evidence, ...change }, now)).toBe(reason);
  });
  it("含活動結束日與展示時間當下", () => {
    const end = "2027-01-31T23:59";
    expect(verifyPurchase(campaign, { ...evidence, occurredAt: end }, end)).toBe("eligible");
  });
});
