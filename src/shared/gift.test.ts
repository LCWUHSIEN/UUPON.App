import { describe, expect, it } from "vitest";
import { giftClaimRejection, giftCreateRejection, giftExpiresAt } from "./gift";

describe("好友贈券規則", () => {
  it("連結 3 天後過期；票券先到期時以票券到期日為準", () => {
    expect(giftExpiresAt("2026-12-30T10:00", "2027-01-31")).toBe("2027-01-02T10:00");
    expect(giftExpiresAt("2026-12-30T10:00", null)).toBe("2027-01-02T10:00");
    expect(giftExpiresAt("2026-12-30T10:00", "2026-12-31")).toBe("2026-12-31T23:59");
  });

  it.each([
    ["unused", false, null],
    ["unused", true, "ticket-received"],
    ["gifting", false, "ticket-gifting"],
    ["used", false, "ticket-not-giftable"],
    ["expired", false, "ticket-not-giftable"],
  ] as const)("票券是 %s、好友送的：%s → %s", (status, received, expected) => {
    expect(giftCreateRejection({ status, received })).toBe(expected);
  });

  const gift = { status: "pending", expiresAt: "2027-01-02T10:00", fromMemberId: "a", ticketUsable: true } as const;
  it.each([
    ["期限內由好友領取", {}, "b", "2027-01-02T10:00", null],
    ["過了期限", {}, "b", "2027-01-02T10:01", "gift-expired"],
    ["票券已不能使用", { ticketUsable: false }, "b", "2027-01-01T10:00", "gift-expired"],
    ["自己領取", {}, "a", "2027-01-01T10:00", "gift-own"],
    ["已被領取", { status: "claimed" as const }, "b", "2027-01-01T10:00", "gift-claimed"],
    ["已收回", { status: "cancelled" as const }, "b", "2027-01-01T10:00", "gift-cancelled"],
  ])("領取檢查：%s", (_, change, member, now, expected) => {
    expect(giftClaimRejection({ ...gift, ...change }, member, now)).toBe(expected);
  });
});
