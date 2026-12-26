import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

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

/* 會員端的配色要和原生 App（金、橘、米白底）分得開（ADR 0022） */
test("會員端主色是商標綠，卡片一律白底；管理端主色仍是金色配深色字", async ({ page }) => {
  await page.goto("/birthday");
  const claim = page.getByRole("button", { name: "領取 50 點" });
  await expect(claim).toHaveCSS("background-color", "rgb(58, 119, 38)");
  await expect(claim).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 248, 243)");
  await expect(page.getByRole("button", { name: "全部" })).toHaveCSS("background-color", "rgb(58, 119, 38)");
  const banner = page.getByRole("region", { name: "品牌圖卡" }).getByRole("listitem").first();
  for (const white of [banner, card(page), page.getByTestId("points-balance")]) {
    await expect(white).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(white).toHaveCSS("background-image", "none");
  }
  await page.goto("/admin");
  const add = page.getByRole("link", { name: "新增活動" });
  await expect(add).toHaveCSS("background-color", "rgb(235, 173, 58)");
  await expect(add).toHaveCSS("color", "rgb(31, 29, 26)");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(253, 251, 247)");
});

/* 頁首風景：同一個主題，每個分頁不同場景（ADR 0029） */
test("五個分頁各有自己的場景，子頁跟著所屬分頁；天空與山丘的顏色都一樣", async ({ page }) => {
  let colors: string[] | undefined;
  for (const [path, name] of [["/", "meadow"], ["/brands", "meadow"], ["/notifications", "meadow"], ["/tasks", "camp"], ["/surveys", "lake"], ["/tasks/campaign-haoshi-survey", "lake"],
    ["/rewards", "market"], ["/rewards/redemption-cloudbean-latte", "market"], ["/me", "treehouse"], ["/tickets", "treehouse"], ["/points", "treehouse"]]) {
    await page.goto(path);
    const scene = page.locator("[data-scene]");
    await expect(scene, path).toHaveAttribute("data-scene", name);
    await expect(scene, path).toHaveAttribute("aria-hidden", "true");
    const found = await page.locator("[data-ground]").evaluateAll((els) => els.map((el) => getComputedStyle(el).stopColor));
    expect(found, path).toEqual(colors ??= found);
  }
});

test("頁首風景上，內文與次要文字的對比都至少 4.5:1；近景只會疊到內文", async ({ page }) => {
  for (const path of ["/", "/surveys"]) {
    await page.goto(path);
    await expect(page.locator("[data-ground]").first()).toBeAttached();
    const ratios = await page.locator("[data-ground]").evaluateAll((grounds) => {
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map((v) => Number(v) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const probe = document.createElement("span");
      document.querySelector("main")!.append(probe);
      const text = (token: string) => { probe.style.color = `var(${token})`; return luminance(getComputedStyle(probe).color); };
      const [primary, secondary] = [text("--color-text-primary"), text("--color-text-secondary")];
      probe.remove();
      return grounds.map((el) => {
        const ink = (el as SVGElement).dataset.ground === "near" ? primary : secondary;
        return (luminance(getComputedStyle(el).stopColor) + 0.05) / (ink + 0.05);
      });
    });
    expect(ratios, path).toHaveLength(13);
    expect(Math.min(...ratios), `${path} ${ratios.map((r) => r.toFixed(1)).join(" ")}`).toBeGreaterThanOrEqual(4.5);
  }
});

for (const width of [320, 390, 1280]) {
  test(`${width}px 點數餘額：標題在上、數字放大，右邊是點數紀錄；六位數也放得下`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route("**/api/member/home*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), balance: 123456 } });
    });
    await page.goto("/");
    const balance = page.getByTestId("points-balance");
    await expect(balance.getByText("點數餘額 123456 點")).toBeVisible();
    const [outer, text, value, records] = await Promise.all([balance, balance.getByText("點數餘額 123456 點"), balance.getByText("123456 點", { exact: true }),
      balance.getByRole("link", { name: "點數紀錄" })].map(async (l) => (await l.boundingBox())!));
    expect(value.y).toBeGreaterThanOrEqual(text.y + 16);
    expect(value.height).toBeLessThan(60);
    expect(value.x + value.width).toBeLessThanOrEqual(records.x);
    expect(records.x + records.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
    expect(records.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("會員端各頁在手機直式的樣子", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path, text] of [["1-home", "/", "熱門兌換商品"], ["2-activities", "/tasks", "為你推薦"], ["3-mall", "/rewards", "全部商品"], ["7-surveys", "/surveys", "U 問卷"], ["8-brand", "/brands/brand-cloudbean", "門市"],
    ["4-me", "/me", "目前沒有未使用的票券。"], ["5-points", "/points", "點數扣除紀錄"], ["6-birthday", "/birthday", "生日快樂！"]]) {
    await page.goto(path);
    await expect(page.getByText(text).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: evidence(`member-palette/${name}.png`) });
  }
});
