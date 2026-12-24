import { describe, expect, it } from "vitest";
import { isReturningMember, verifyOffPeak, verifyPurchase, verifyReturn, type PurchaseEvidence } from "./purchase";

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

describe("離峰消費證據", () => {
  // 2026-12-21 是星期一
  const offPeak = { ...campaign, templateFields: { minSpend: 150, days: [1, 2, 3, 4, 5], from: "14:00", to: "17:00" } };
  const later = "2026-12-31T10:00";
  it.each([
    ["2026-12-21T14:00", "eligible"],
    ["2026-12-21T16:59", "eligible"],
    ["2026-12-21T17:00", "purchase-outside-hours"],
    ["2026-12-21T13:59", "purchase-outside-hours"],
    ["2026-12-26T15:00", "purchase-outside-hours"],
  ] as const)("%s → %s", (occurredAt, expected) => {
    expect(verifyOffPeak(offPeak, { ...evidence, occurredAt }, later)).toBe(expected);
  });
  it("仍要符合指定消費的條件", () => {
    expect(verifyOffPeak(offPeak, { ...evidence, occurredAt: "2026-12-21T15:00", amountNtd: 100 }, later)).toBe("purchase-spend-insufficient");
  });
});

describe("好久不見", () => {
  const winBack = { ...campaign, templateFields: { minSpend: 150, inactiveDays: 30 } };
  const at = evidence.occurredAt;
  it.each([
    [["2026-11-20T18:00", at], "eligible"],
    [["2026-11-21T08:00", at], "purchase-too-recent"],
    [["2026-10-01T08:00", "2026-12-18T08:00", at], "purchase-too-recent"],
    [[at], "purchase-not-returning"],
  ] as const)("過去消費 %j → %s", (history, expected) => {
    expect(verifyReturn(winBack, evidence, now, history)).toBe(expected);
  });
  it.each([
    [[], false],
    [["2026-11-20T18:00"], true],
    [["2026-12-01T18:00"], false],
    [["2026-11-20T18:00", at], true],
    [["2026-12-01T18:00", at], false],
    [["2026-11-20T18:00", "2026-12-20T10:30"], true],
  ] as const)("過去消費 %j，看得到活動：%s", (history, expected) => {
    expect(isReturningMember(winBack, now, history)).toBe(expected);
  });
});
