import { describe, expect, it } from "vitest";
import type { BirthdayGift } from "./birthday";
import { checkInStatus } from "./check-in";
import { readyRewards } from "./ready-rewards";

const gift: BirthdayGift = { points: 50, rejection: null, expiresOn: "2026-12-31" };

describe("今天就能拿到的點數", () => {
  it("生日禮可領、再簽到 1 天就集滿時，兩項都列出並合計", () => {
    const { rewards, total } = readyRewards(gift, checkInStatus(6, false, 0));
    expect(rewards).toEqual([
      { kind: "birthday-gift", points: 50, expiresOn: "2026-12-31" },
      { kind: "check-in", points: 20 },
    ]);
    expect(total).toBe(70);
  });

  it("還要簽到好幾天、今天已簽到或本月已發完時，簽到不算今天就能拿到", () => {
    for (const checkIn of [checkInStatus(5, false, 0), checkInStatus(6, true, 0), checkInStatus(7, true, 0), checkInStatus(6, false, 1000)]) {
      expect(readyRewards(gift, checkIn).total).toBe(50);
    }
  });

  it("生日禮不能領取，或資料還沒載入時不列出", () => {
    expect(readyRewards({ ...gift, rejection: "birthday-gift-claimed" }, checkInStatus(6, false, 0)).total).toBe(20);
    expect(readyRewards(undefined, undefined)).toEqual({ rewards: [], total: 0 });
  });
});
