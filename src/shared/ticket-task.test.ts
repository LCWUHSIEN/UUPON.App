import { describe, expect, it } from "vitest";
import { verifyTicket, type TicketEvidence } from "./ticket-task";

const campaign = { brandId: "tea", storeIds: ["shilin"], startDate: "2026-12-10", endDate: "2026-12-31" };
const use: TicketEvidence = { brandId: "tea", storeId: "shilin", occurredAt: "2026-12-20T10:00" };
const now = "2026-12-20T10:00";

describe("票券類任務的證據", () => {
  it("在適用門市核銷符合", () => {
    expect(verifyTicket(campaign, use, now)).toBe("eligible");
  });
  it.each([
    [{ brandId: "coffee" }, "ticket-brand-mismatch"],
    [{ storeId: "daan" }, "ticket-store-mismatch"],
    [{ occurredAt: "2026-12-09T23:59" }, "ticket-outside-period"],
    [{ occurredAt: "2026-12-20T10:01" }, "ticket-future"],
  ] as const)("拒絕 %j", (change, reason) => {
    expect(verifyTicket(campaign, { ...use, ...change }, now)).toBe(reason);
  });
});
