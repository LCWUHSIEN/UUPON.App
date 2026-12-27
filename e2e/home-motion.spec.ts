import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 首頁頁首的動態：吉祥物探頭揮手、雲飄過、櫻花落下（ADR 0029）。動畫停在指定的時間點再檢查，結果不受執行快慢影響。 */

const seek = (page: Page, ms: number) => page.evaluate((time) => {
  for (const animation of document.getAnimations()) {
    if (!(animation.effect as KeyframeEffect).target?.closest(".ui-mascot, .ui-scene")) continue;
    animation.pause();
    animation.currentTime = time;
  }
}, ms);

/** 元素相對於畫面的變形：a、b、c、d 是旋轉與縮放，x、y 是位移 */
const matrix = (page: Page, selector: string) => page.locator(selector).evaluate((el) => {
  const { a, b, c, d, f } = new DOMMatrix(getComputedStyle(el).transform);
  return { a, b, c, d, y: f };
});

test("吉祥物先躲在餘額卡後面，探頭、站高揮手，再回到原位", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByTestId("points-balance")).toBeVisible();
  const height = (await page.locator(".ui-mascot-figure").boundingBox())!.height;
  const y: Record<string, number> = {};
  const angle: number[] = [];
  for (const [name, ms] of [["躲著", 0], ["探頭", 1_800], ["揮手", 4_500], ["休息", 10_000]] as const) {
    await seek(page, ms);
    y[name] = (await matrix(page, ".ui-mascot-figure")).y / height;
  }
  expect(y["躲著"]).toBeGreaterThan(0.45);
  expect(y["探頭"]).toBeGreaterThan(0.1);
  expect(y["探頭"]).toBeLessThan(y["躲著"]!);
  expect(y["揮手"]).toBeLessThan(-0.1);
  expect(Math.abs(y["休息"]!)).toBeLessThan(0.02);
  for (let ms = 3_600; ms <= 6_800; ms += 100) {
    await seek(page, ms);
    const { a, b } = await matrix(page, ".ui-mascot-hand");
    angle.push(Math.round((Math.atan2(b, a) * 180) / Math.PI));
  }
  const turns = angle.filter((v, i) => i > 0 && i < angle.length - 1 && v > angle[i - 1]! && v >= angle[i + 1]!);
  expect(turns.length, `手的角度 ${angle.join(" ")}`).toBeGreaterThanOrEqual(3);
});

test("吉祥物全程不變形：只有移動和旋轉，長寬比和原圖相同", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("points-balance")).toBeVisible();
  for (const image of await page.locator(".ui-mascot img").all()) {
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(411);
    const { width, height } = await image.evaluate((el: HTMLImageElement) => ({ width: el.offsetWidth, height: el.offsetHeight }));
    expect(Math.abs(width / height - 411 / 530)).toBeLessThan(0.01);
  }
  for (let ms = 0; ms <= 16_000; ms += 250) {
    await seek(page, ms);
    for (const part of [".ui-mascot-figure", ".ui-mascot-hand"]) {
      const { a, b, c, d } = await matrix(page, part);
      // 沒有縮放、壓扁、傾斜或左右相反時，a = d、b = -c，而且長度是 1
      for (const off of [a - d, b + c, a * a + b * b - 1]) expect(Math.abs(off), `${part} ${ms}ms`).toBeLessThan(0.001);
    }
  }
});

test("雲和櫻花只在首頁，會移動，不擋操作，也不撐寬畫面", async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    for (const selector of [".ui-sky i", ".ui-petals i"]) {
      const first = page.locator(selector).first();
      await expect(first).toBeAttached();
      await seek(page, 1_000);
      const before = (await first.boundingBox())!;
      await seek(page, 3_000);
      expect((await first.boundingBox())!.x, selector).toBeLessThan(before.x);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await seek(page, 4_500);
    await page.screenshot({ path: evidence(`home-motion/${width}.png`), clip: { x: 0, y: 0, width, height: 420 } });
  }
  await page.getByRole("link", { name: "點數紀錄" }).click();
  await expect(page).toHaveURL(/\/points$/);
  await expect(page.locator(".ui-petals, .ui-sky")).toHaveCount(0);
});

test("系統設定減少動態效果時全部靜止，吉祥物停在探頭的樣子", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".ui-mascot-figure")).toBeVisible();
  await expect(page.locator(".ui-mascot-figure")).toHaveCSS("transform", "none");
  for (const selector of [".ui-sky", ".ui-petals"]) await expect(page.locator(selector)).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest(".ui-mascot, .ui-scene")).length)).toBe(0);
});
