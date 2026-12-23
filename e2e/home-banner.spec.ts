import { expect, test, type Page } from "@playwright/test";

/* 首頁的類別順序、活動圖卡輪播與熱門兌換商品。 */

const carousel = (page: Page) => page.getByRole("region", { name: "活動圖卡" });
const currentDot = (page: Page) => carousel(page).locator('button[aria-current="true"]');
const dot = (page: Page, n: number) => carousel(page).getByRole("button", { name: `第 ${n} 張`, exact: false });

test("品牌類別依字數由少到多排列", async ({ page }) => {
  await page.goto("/");
  const chips = page.getByRole("group", { name: "品牌類別" }).getByRole("button");
  await expect(chips).toHaveCount(6);
  // 按鈕裡另有一份看不到的粗體字用來固定寬度，所以讀按鈕名稱
  for (const [i, name] of ["全部", "咖啡", "餐飲", "飲料", "烘焙甜點", "生活零售"].entries()) await expect(chips.nth(i)).toHaveAccessibleName(name);
});

test("活動圖卡定時切換，最後一張之後回到第一張；可以暫停", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
  const total = await carousel(page).getByRole("listitem").count();
  expect(total).toBeGreaterThan(1);
  for (let n = 2; n <= total + 1; n++) {
    await page.clock.runFor(5_000);
    await expect(dot(page, n > total ? 1 : n)).toHaveAttribute("aria-current", "true");
  }
  await carousel(page).getByRole("button", { name: "暫停自動切換" }).click();
  await page.clock.runFor(20_000);
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
  await carousel(page).getByRole("button", { name: "開始自動切換" }).click();
  await page.clock.runFor(5_000);
  await expect(dot(page, 2)).toHaveAttribute("aria-current", "true");
});

test("點圓點切換到那一張；點活動圖卡進入任務", async ({ page }) => {
  await page.goto("/");
  await dot(page, 3).click();
  await expect(currentDot(page)).toHaveAccessibleName(/^第 3 張/);
  const slide = carousel(page).getByRole("link").nth(2);
  const href = (await slide.getAttribute("href"))!;
  await slide.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("系統設定減少動態效果時不自動切換", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await expect(carousel(page).getByRole("button", { name: "開始自動切換" })).toBeVisible();
  await page.clock.runFor(20_000);
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
});

test("活動圖卡不會讓頁面左右捲動", async ({ page }) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(carousel(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
  }
});

test("熱門兌換商品的圖片上不疊商標；活動卡的說明在逗點後換行", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const items = page.getByRole("region", { name: "熱門兌換商品" }).getByRole("listitem");
  await expect(items).toHaveCount(4);
  // 每個商品只有商品圖和點數圖示
  for (const item of await items.all()) await expect(item.locator("img")).toHaveCount(2);

  const card = page.getByTestId("campaign-campaign-haoshi-survey");
  const [first, second] = [card.getByText("告訴我們你的口味，", { exact: true }), card.getByText("完成送 30 點", { exact: true })];
  await expect(first).toBeVisible();
  const [above, below] = [(await first.boundingBox())!, (await second.boundingBox())!];
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height - 1);
  expect(below.x).toBeCloseTo(above.x, 0);
});

test("熱門兌換商品：手機一排兩個，點商品到商品頁，查看全部到商城", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const section = page.getByRole("region", { name: "熱門兌換商品" });
  const items = section.getByRole("listitem");
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText("40 點");
  const [a, b, c] = await Promise.all([0, 1, 2].map(async (i) => (await items.nth(i).boundingBox())!));
  expect(Math.round(a!.y)).toBe(Math.round(b!.y));
  expect(c!.y).toBeGreaterThan(a!.y);
  await section.getByRole("link", { name: "雲豆咖啡燕麥拿鐵兌換券" }).click();
  await expect(page).toHaveURL(/\/rewards\/redemption-cloudbean-latte$/);
  await page.goBack();
  await section.getByRole("link", { name: "查看全部" }).click();
  await expect(page).toHaveURL(/\/rewards$/);
});
