import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 頁首的動態（ADR 0029）：首頁有吉祥物探頭揮手、雲飄過、櫻花落下；其他分頁只有櫻花。動畫停在指定的時間點再檢查，結果不受執行快慢影響。 */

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

test("吉祥物先躲在餘額卡後面，探頭、站高揮手，之後留在原地呼吸", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByTestId("points-balance")).toBeVisible();
  const height = (await page.locator(".ui-mascot-figure").boundingBox())!.height;
  const y: Record<string, number> = {};
  const angle: number[] = [];
  for (const [name, ms] of [["躲著", 0], ["探頭", 600], ["揮手", 2_500], ["揮完", 4_200]] as const) {
    await seek(page, ms);
    y[name] = (await matrix(page, ".ui-mascot-figure")).y / height;
  }
  expect(y["躲著"]).toBeGreaterThan(0.45);
  expect(y["探頭"]).toBeGreaterThan(0.1);
  expect(y["探頭"]).toBeLessThan(y["躲著"]!);
  expect(y["揮手"]).toBeLessThan(-0.1);
  // 不縮回去：之後一直在原地，只有輕微的上下起伏，手也放下了
  const breath: number[] = [];
  for (let ms = 4_200; ms <= 30_000; ms += 300) {
    await seek(page, ms);
    breath.push((await matrix(page, ".ui-mascot-figure")).y / height);
  }
  expect(Math.max(...breath) - y["揮完"]!).toBeLessThan(0.02);
  expect(Math.max(...breath) - Math.min(...breath)).toBeGreaterThan(0.008);
  expect(Math.min(...breath)).toBeGreaterThan(y["揮完"]! - 0.005);
  const { a, b } = await matrix(page, ".ui-mascot-arm >> nth=0");
  expect(Math.atan2(b, a)).toBeLessThan(-0.6);
  // 手臂繞著肩膀來回擺，至少三次
  for (let ms = 1_200; ms <= 3_400; ms += 50) {
    await seek(page, ms);
    const { a, b } = await matrix(page, ".ui-mascot-arm >> nth=0");
    angle.push(Math.round((Math.atan2(b, a) * 180) / Math.PI));
  }
  const turns = angle.filter((v, i) => i > 0 && i < angle.length - 1 && v > angle[i - 1]! && v >= angle[i + 1]!);
  expect(turns.length, `手的角度 ${angle.join(" ")}`).toBeGreaterThanOrEqual(3);
});

test("吉祥物全程不變形：只有移動和旋轉，長寬比和原圖相同", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("points-balance")).toBeVisible();
  // 身體與手掌都用原圖的大小；手臂只用圓弧，沒有折角（直線與直線相接）
  const parts = await page.locator(".ui-mascot image").evaluateAll((all) => all.map((el) => [el.getAttribute("width"), el.getAttribute("height"), new DOMMatrix(getComputedStyle(el).transform).is2D]));
  expect(parts).toEqual([["411", "530", true], ["411", "530", true]]);
  const { width, height } = await page.locator(".ui-mascot-figure").evaluate((el) => ({ width: parseFloat(getComputedStyle(el).width), height: parseFloat(getComputedStyle(el).height) }));
  expect(Math.abs(width / height - 411 / 530)).toBeLessThan(0.01);
  for (const arc of await page.locator(".ui-mascot path").all()) expect(await arc.getAttribute("d")).toMatch(/^M[\d. ]+A/);
  for (let ms = 0; ms <= 9_000; ms += 150) {
    await seek(page, ms);
    for (const part of [".ui-mascot-figure", ".ui-mascot-arm >> nth=0", ".ui-mascot-arm >> nth=1"]) {
      const { a, b, c, d } = await matrix(page, part);
      // 沒有縮放、壓扁、傾斜或左右相反時，a = d、b = -c，而且長度是 1
      for (const off of [a - d, b + c, a * a + b * b - 1]) expect(Math.abs(off), `${part} ${ms}ms`).toBeLessThan(0.001);
    }
  }
});

test("首頁的雲和櫻花會移動，不擋操作，也不撐寬畫面", async ({ page }) => {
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
    await seek(page, 2_600);
    await page.screenshot({ path: evidence(`home-motion/${width}.png`), clip: { x: 0, y: 0, width, height: 420 } });
  }
  await page.getByRole("link", { name: "點數紀錄" }).click();
  await expect(page).toHaveURL(/\/points$/);
  await expect(page.locator(".ui-petals, .ui-sky")).toHaveCount(0);
});

test("其他四個分頁也有櫻花，比首頁少，從文字後面飄過；子頁維持靜止", async ({ page }) => {
  await page.goto("/");
  const shown = () => page.locator(".ui-petals i").filter({ visible: true }).count();
  await expect(page.locator(".ui-petals i").first()).toBeAttached();
  const home = await shown();
  for (const [name, path] of [["activities", "/tasks"], ["surveys", "/surveys"], ["mall", "/rewards"], ["me", "/me"]]) {
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path!);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const petals = page.locator(".ui-petals i");
      await expect(petals.first()).toBeVisible();
      expect(await shown()).toBeLessThan(home);
      await expect(page.locator(".ui-sky")).toHaveCount(0);
      await seek(page, 1_000);
      const before = (await petals.first().boundingBox())!;
      await seek(page, 3_000);
      const after = (await petals.first().boundingBox())!;
      expect(after.x).toBeLessThan(before.x);
      expect(after.y).toBeGreaterThan(before.y);
      // 風景整層在內容後面，花瓣不會蓋住標題，也不擋點選
      const style = await page.locator(".ui-scene").evaluate((el) => ({ z: getComputedStyle(el).zIndex, events: getComputedStyle(el).pointerEvents }));
      expect(style).toEqual({ z: "-1", events: "none" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await seek(page, 5_000);
      // 手機上隨時看得到幾片，不會少到像沒有
      const inView = await petals.evaluateAll((all) => all.filter((el) => {
        const { x, y, width } = el.getBoundingClientRect();
        return width > 0 && x > 0 && x < window.innerWidth && y > 0 && y < document.querySelector(".ui-scene")!.getBoundingClientRect().bottom;
      }).length);
      expect(inView, `${path} ${width}`).toBeGreaterThanOrEqual(5);
      if (width === 390) await page.screenshot({ path: evidence(`home-motion/${name}.png`), clip: { x: 0, y: 0, width, height: 420 } });
    }
  }
  for (const path of ["/tasks/campaign-dailypick-survey", "/tickets", "/notifications"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".ui-petals, .ui-sky"), path).toHaveCount(0);
  }
});

test("系統設定減少動態效果時全部靜止，吉祥物直接站在餘額卡後面", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".ui-mascot-figure")).toBeVisible();
  const height = (await page.locator(".ui-mascot-figure").boundingBox())!.height;
  expect((await matrix(page, ".ui-mascot-figure")).y / height).toBeCloseTo(-0.19, 2);
  for (const selector of [".ui-sky", ".ui-petals"]) await expect(page.locator(selector)).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest(".ui-mascot, .ui-scene")).length)).toBe(0);
  await page.goto("/rewards");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".ui-petals")).toBeHidden();
});
