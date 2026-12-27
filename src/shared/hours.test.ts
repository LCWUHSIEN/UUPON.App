import { describe, expect, it } from "vitest";
import { isOpenAt, weekdaysText, weeklyHoursText, type WeeklyHours } from "./hours";

// 2026-12-20 是星期日，2026-12-21 是星期一
const hours: WeeklyHours = [
  { open: "09:00", close: "18:00" },
  null,
  { open: "09:00", close: "18:00" },
  { open: "09:00", close: "18:00" },
  { open: "09:00", close: "18:00" },
  { open: "09:00", close: "18:00" },
  { open: "09:00", close: "18:00" },
];

describe("門市營業中判斷", () => {
  it.each([
    ["2026-12-20T08:59", false],
    ["2026-12-20T09:00", true],
    ["2026-12-20T17:59", true],
    ["2026-12-20T18:00", false],
    ["2026-12-21T12:00", false],
  ])("展示時間 %s 營業中：%s", (time, open) => {
    expect(isOpenAt(hours, time)).toBe(open);
  });
});

describe("一行文字的營業時間", () => {
  const day = { open: "09:00", close: "18:00" };
  it("每天相同時寫「每天」；時間相同的日子寫在一起，由星期一開始", () => {
    expect(weeklyHoursText(Array.from({ length: 7 }, () => day))).toBe("每天 09:00–18:00");
    expect(weeklyHoursText([day, null, day, day, day, day, day])).toBe("週一公休、週二三四五六日 09:00–18:00");
    expect(weeklyHoursText(Array.from({ length: 7 }, () => null))).toBe("每天公休");
  });
});

describe("星期的寫法", () => {
  it.each([
    [[1, 2, 3, 4, 5], "週一至週五"],
    [[5, 3, 1, 2, 4], "週一至週五"],
    [[2, 3, 4, 5, 6, 0], "週二至週日"],
    [[6, 0], "週六、週日"],
    [[1, 3, 5], "週一、週三、週五"],
    [[1, 2, 3, 6], "週一至週三、週六"],
    [[0], "週日"],
    [[0, 1, 2, 3, 4, 5, 6], "每天"],
  ])("%j 寫成「%s」：連續三天以上用「至」", (days, text) => {
    expect(weekdaysText(days)).toBe(text);
  });
});
