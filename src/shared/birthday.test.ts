import { describe, expect, it } from "vitest";
import { birthdayGift, birthdayGiftSourceId, BIRTHDAY_GIFT_YEARLY_QUOTA } from "./birthday";

const gift = (birthMonth: number | null, today: string, usage = {}) => birthdayGift(birthMonth, today, { claimed: false, issued: 0, ...usage });

describe("生日禮", () => {
  it("生日當月的第一天到最後一天都能領取，期限是月底（含閏年 2 月）", () => {
    expect(gift(12, "2026-12-01")).toEqual({ points: 50, rejection: null, expiresOn: "2026-12-31" });
    expect(gift(12, "2026-12-31").rejection).toBeNull();
    expect(gift(2, "2028-02-10").expiresOn).toBe("2028-02-29");
  });
  it("不是生日當月、沒有生日資料、已領取或發完時不能領取", () => {
    expect(gift(12, "2027-01-01")).toMatchObject({ rejection: "not-birthday-month", expiresOn: null });
    expect(gift(null, "2026-12-01").rejection).toBe("not-birthday-month");
    expect(gift(12, "2026-12-01", { claimed: true }).rejection).toBe("birthday-gift-claimed");
    expect(gift(12, "2026-12-01", { issued: BIRTHDAY_GIFT_YEARLY_QUOTA - 1 }).rejection).toBeNull();
    expect(gift(12, "2026-12-01", { issued: BIRTHDAY_GIFT_YEARLY_QUOTA }).rejection).toBe("birthday-gift-exhausted");
  });
  it("每年的領取分開計算", () => {
    expect(birthdayGiftSourceId("a", "2026-12-01")).not.toBe(birthdayGiftSourceId("a", "2027-12-01"));
  });
});
