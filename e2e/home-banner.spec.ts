import { expect, test, type Page } from "@playwright/test";

/* 首頁的類別順序、品牌圖卡輪播與熱門兌換商品。 */

const carousel = (page: Page) => page.getByRole("region", { name: "品牌圖卡" });
const currentDot = (page: Page) => carousel(page).locator('button[aria-current="true"]');
const dot = (page: Page, n: number) => carousel(page).getByRole("button", { name: `第 ${n} 張`, exact: false });

test("品牌類別依字數由少到多排列", async ({ page }) => {
  await page.goto("/");
  const chips = page.getByRole("group", { name: "品牌類別" }).getByRole("button");
  await expect(chips).toHaveCount(6);
  // 按鈕裡另有一份看不到的粗體字用來固定寬度，所以讀按鈕名稱
  for (const [i, name] of ["全部", "咖啡", "餐飲", "飲料", "烘焙甜點", "生活零售"].entries()) await expect(chips.nth(i)).toHaveAccessibleName(name);
});

test("品牌圖卡每四秒切換，最後一張之後回到第一張", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
  const total = await carousel(page).getByRole("listitem").count();
  expect(total).toBeGreaterThan(1);
  for (let n = 2; n <= total + 1; n++) {
    await page.clock.runFor(4_000);
    await expect(dot(page, n > total ? 1 : n)).toHaveAttribute("aria-current", "true");
  }
  await expect(carousel(page).getByRole("button")).toHaveCount(total);
});

test("點圓點切換到那一張；點品牌圖卡進入品牌頁", async ({ page }) => {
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
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
  await page.clock.runFor(20_000);
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
});

test("手動滑動品牌圖卡時，圓點跟著選中", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(dot(page, 1)).toHaveAttribute("aria-current", "true");
  const track = carousel(page).getByRole("list");
  await track.evaluate((list) => { list.scrollLeft = list.clientWidth; });
  await expect(dot(page, 2)).toHaveAttribute("aria-current", "true");
});

test("品牌圖卡不會讓頁面左右捲動", async ({ page }) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(carousel(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
  }
});

test("品牌圖卡介紹品牌，不放任務或問卷；跟著品牌類別篩選", async ({ page }) => {
  await page.goto("/");
  const links = carousel(page).getByRole("link");
  await expect(links).toHaveCount(5);
  const logos = carousel(page).locator(".ui-banner-logo");
  await expect(logos).toHaveCount(5);
  for (const logo of await logos.all()) {
    await expect(logo).toHaveAttribute("src", /^data:image\/webp[;,]|\/images\/logos\/[^/]+\.webp$/);
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  const scenes = carousel(page).locator(".ui-banner-scene");
  await expect(scenes).toHaveCount(5);
  for (const scene of await scenes.all()) {
    await expect(scene).toHaveAttribute("src", /\/brand-scenes\/[^/]+\.webp$/);
    await expect.poll(() => scene.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  for (const link of await links.all()) expect(await link.getAttribute("href")).toMatch(/^\/brands\/brand-/);
  await expect(carousel(page)).toContainText("以台灣茶為基底的虛構手搖飲品牌");
  await expect(carousel(page)).not.toContainText(/問卷|指定消費|僅供展示|\d+ 點/);
  const card = carousel(page).getByRole("listitem").first();
  const cardWidth = await card.evaluate((el) => el.clientWidth);
  const imageWidth = (await card.locator(".ui-banner-scene").boundingBox())!.width;
  expect(imageWidth).toBeCloseTo(cardWidth / 2, 0);
  await page.getByRole("button", { name: "飲料" }).click();
  await expect(links).toHaveCount(1);
  await expect(links).toHaveText("晴茶飲");
});

test("熱門兌換商品的圖片上不疊商標；示範活動卡的說明不重複寫點數", async ({ page }) => {
  await page.goto("/");
  const items = page.getByRole("region", { name: "熱門兌換商品" }).getByRole("listitem");
  await expect(items).toHaveCount(4);
  // 每個商品只有商品圖和點數圖示
  for (const item of await items.all()) await expect(item.locator("img")).toHaveCount(2);
  const cards = page.getByRole("region", { name: "首頁精選" }).getByTestId(/^campaign-/);
  await expect(cards).toHaveCount(4);
  // 點數只在右上角標示一次
  for (const card of await cards.all()) expect((await card.textContent())!.match(/\d+ 點/g)).toHaveLength(1);
});

test("活動卡的說明在逗點後換行", async ({ page }) => {
  await page.route("**/api/member/home", async (route) => {
    const response = await route.fetch();
    const home = await response.json() as { campaigns: { id: string; copy: string }[] };
    home.campaigns.find((c) => c.id === "campaign-haoshi-survey")!.copy = "前半句，後半句";
    await route.fulfill({ response, json: home });
  });
  await page.goto("/");
  const card = page.getByTestId("campaign-campaign-haoshi-survey");
  const [first, second] = [card.getByText("前半句，", { exact: true }), card.getByText("後半句", { exact: true })];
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
