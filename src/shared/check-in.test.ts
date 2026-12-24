import { describe, expect, it } from "vitest";
import { CHECK_IN_MONTHLY_QUOTA, checkInStatus } from "./check-in";

describe("每日簽到的進度", () => {
  it.each([
    [0, false, 0],
    [6, false, 6],
    [6, true, 6],
    [7, true, 7], // 集滿當天顯示滿格
    [7, false, 0], // 隔天開始下一輪
    [8, true, 1],
    [14, true, 7],
  ])("累計 %i 天，今天已簽到：%s → 這一輪 %i 天", (total, checkedToday, days) => {
    expect(checkInStatus(total, checkedToday, 0)).toMatchObject({ days, checkedToday, exhausted: false });
  });

  it("這個月的獎勵發完時，只擋下會集滿的那一次簽到", () => {
    const full = CHECK_IN_MONTHLY_QUOTA;
    expect(checkInStatus(6, false, full).exhausted).toBe(true);
    expect(checkInStatus(6, false, full - 1).exhausted).toBe(false);
    expect(checkInStatus(5, false, full).exhausted).toBe(false);
    expect(checkInStatus(7, true, full).exhausted).toBe(false);
  });
});
