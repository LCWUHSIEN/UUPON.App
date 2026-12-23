import { expect, test, type Page } from "@playwright/test";

/* 品牌識別：商標、點數圖示、任務圖卡的商品圖，以及兩端的主色。 */

const card = (page: Page) => page.getByTestId("campaign-campaign-haoshi-survey");
const box = async (page: Page, selector: string) => (await card(page).locator(selector).first().boundingBox())!;

test("首頁標題是商標，報讀器仍唸 UUPON；點數餘額前有點數圖示", async ({ page }) => {
  await page.goto("/");
  const title = page.getByRole("heading", { level: 1, name: "UUPON" });
  await expect(title.getByRole("img", { name: "UUPON" })).toBeVisible();
  // 點數圖示只是裝飾，不唸出來
  const icon = page.getByRole("main").getByText(/^點數餘額/).locator('img[alt=""]');
  await expect(icon).toBeVisible();
  for (const img of [title.locator("img"), icon]) {
    expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
});

for (const width of [320, 390, 639]) {
  test(`${width}px 直版：商品圖在卡片右側，文字留在左邊`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    const [outer, image, text] = [(await card(page).boundingBox())!, await box(page, "img"), await box(page, "p")];
    expect(image.x).toBeGreaterThan(outer.x + outer.width * 0.35);
    expect(image.height).toBeGreaterThan(outer.height - 6);
    expect(text.x + text.width).toBeLessThan(outer.x + outer.width * 0.66);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

for (const width of [640, 1024, 1280]) {
  test(`${width}px 寬版：商品圖在上，文字在下`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    const [outer, image, title] = [(await card(page).boundingBox())!, await box(page, "img"), (await card(page).getByRole("heading").boundingBox())!];
    expect(image.width).toBeGreaterThan(outer.width - 6);
    expect(title.y).toBeGreaterThan(image.y + image.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("五個品牌類別的任務圖卡都有商品圖；點圖片也能進入任務", async ({ page }) => {
  await page.goto("/tasks");
  const cards = page.getByRole("main").getByTestId(/^(campaign|recommendation)-/);
  await expect(cards.first()).toBeVisible();
  for (const item of await cards.all()) {
    const image = item.locator("img").first();
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100);
  }
  await page.goto("/");
  await expect(card(page)).toBeVisible();
  await card(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const image = await box(page, "img");
  await page.mouse.click(image.x + image.width - 30, image.y + image.height - 30);
  await expect(page).toHaveURL(/\/tasks\/campaign-haoshi-survey$/);
});

test("會員端主色是紅色配白字，管理端主色是金色配深色字", async ({ page }) => {
  await page.goto("/");
  const all = page.getByRole("button", { name: "全部" });
  await expect(all).toHaveCSS("background-color", "rgb(198, 40, 34)");
  await expect(all).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.goto("/admin");
  const add = page.getByRole("link", { name: "新增活動" });
  await expect(add).toHaveCSS("background-color", "rgb(235, 173, 58)");
  await expect(add).toHaveCSS("color", "rgb(31, 29, 26)");
});
