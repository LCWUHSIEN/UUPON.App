import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { evidence } from "./evidence";

/* 品牌識別：商標、點數圖示、任務圖卡的商品圖，以及兩端的主色。 */

/** 品牌頁的活動卡，和清單上的是同一個元件 */
const cardPage = "/brands/brand-haoshi";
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
  test(`${width}px 直版：商品圖與文字各佔一半`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(cardPage);
    await expect(card(page)).toBeVisible();
    const [outer, image, text] = [(await card(page).boundingBox())!, await box(page, "img"), await box(page, "p")];
    expect(Math.abs(image.x - (outer.x + outer.width / 2))).toBeLessThan(2);
    expect(image.height).toBeGreaterThan(outer.height - 6);
    expect(text.x + text.width).toBeLessThan(image.x);
    const points = await box(page, ".ui-photo-corner .ui-points");
    expect(points.x + points.width).toBeLessThanOrEqual(image.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

for (const width of [640, 1024, 1280]) {
  test(`${width}px 寬版：商品圖在上，文字在下`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(cardPage);
    await expect(card(page)).toBeVisible();
    const [outer, image, title] = [(await card(page).boundingBox())!, await box(page, "img"), (await card(page).getByRole("heading").boundingBox())!];
    expect(image.width).toBeGreaterThan(outer.width - 6);
    expect(title.y).toBeGreaterThan(image.y + image.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

/* 手機上活動與 U 問卷的任務圖卡精簡成幾行，其餘在任務頁 */
for (const [path, id] of [["/tasks", "campaign-haoshi-purchase"], ["/surveys", "campaign-haoshi-survey"]] as const) {
  test(`手機直式的 ${path} 一次看得到三張任務圖卡；品牌與門市在任務頁`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const cards = page.getByTestId(/^recommendation-/);
    await expect(cards.nth(2)).toBeVisible();
    const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
    const third = (await cards.nth(2).boundingBox())!;
    expect(third.y + third.height).toBeLessThanOrEqual(nav.y);
    await expect(cards.first().getByRole("link")).toHaveCount(1);
    await page.goto(`/tasks/${id}`);
    await expect(page.getByRole("link", { name: "好食堂", exact: true })).toHaveAttribute("href", "/brands/brand-haoshi");
    await expect(page.getByRole("link", { name: /^好食堂 .*店$/ }).first()).toHaveAttribute("href", /^\/stores\//);
  });
}

test("示範活動與問卷各用不同圖片，點圖片也能進入任務", async ({ page }) => {
  const sources = new Set<string>();
  for (const [route, count] of [["/tasks", 8], ["/surveys", 4]] as const) {
    await page.goto(route);
    const cards = page.getByRole("main").getByTestId(/^(campaign|recommendation)-/);
    await expect(cards).toHaveCount(count);
    for (const item of await cards.all()) {
      const image = item.locator(".ui-photo");
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100);
      const source = await image.getAttribute("src");
      expect(source).toBeTruthy();
      expect(sources.has(source!)).toBe(false);
      sources.add(source!);
    }
  }
  await page.goto(cardPage);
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
  await expect(page.getByRole("button", { name: "簽到" })).toHaveCSS("background-color", "rgb(58, 119, 38)");
  const tile = page.getByRole("list", { name: "品牌圖卡" }).getByRole("listitem").first();
  for (const white of [tile, page.getByTestId("points-balance")]) {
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
test("五個分頁各有自己的場景，子頁跟著所屬分頁；標題長短不一的詳情頁用草原", async ({ page }) => {
  for (const [path, name] of [["/", "meadow"], ["/brands", "meadow"], ["/notifications", "meadow"], ["/tasks", "camp"], ["/surveys", "lake"], ["/tasks/campaign-haoshi-survey", "meadow"],
    ["/rewards", "market"], ["/rewards/redemption-cloudbean-latte", "meadow"], ["/me", "treehouse"], ["/tickets", "treehouse"], ["/tasks/completed", "treehouse"], ["/points", "treehouse"]]) {
    await page.goto(path);
    const scene = page.locator("[data-scene]");
    await expect(scene, path).toHaveAttribute("data-scene", name);
    await expect(scene, path).toHaveAttribute("aria-hidden", "true");
  }
});

/** 直接疊在風景上的每段文字，和背後畫面的對比（取背後較不利的那一成像素） */
async function sceneryContrast(page: Page) {
  const texts = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const bottom = document.querySelector("[data-scene]")!.getBoundingClientRect().bottom;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const found: { text: string; color: string; x: number; y: number; width: number; height: number }[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent!.trim()) continue;
      let el: Element | null = node.parentElement;
      while (el && el !== main && getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)" && getComputedStyle(el).position !== "absolute") el = el.parentElement;
      if (el !== main) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const { x, y, width, height } of range.getClientRects()) {
        if (width > 1 && y < bottom && y + height <= innerHeight) found.push({ text: node.textContent!, color: getComputedStyle(node.parentElement!).color, x, y, width, height });
      }
    }
    return found;
  });
  const style = await page.addStyleTag({ content: "main * { color: transparent !important; transition: none !important; }" });
  const shot = (await page.screenshot({ scale: "css" })).toString("base64");
  await style.evaluate((el) => (el as HTMLElement).remove());
  return page.evaluate(async ({ shot, texts }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    return texts.map(({ text, color, x, y, width, height }) => {
      const { data } = context.getImageData(x, y, width, height);
      const grounds: number[] = [];
      for (let i = 0; i < data.length; i += 4) grounds.push(luminance([data[i]!, data[i + 1]!, data[i + 2]!]));
      grounds.sort((a, b) => a - b);
      const ink = luminance(color.match(/[\d.]+/g)!.slice(0, 3).map(Number));
      return { text, ratio: (grounds[Math.floor(grounds.length / 10)]! + 0.05) / (ink + 0.05) };
    });
  }, { shot, texts });
}

for (const width of [320, 390, 1280]) {
  test(`${width}px 直接疊在風景上的文字，對比至少 4.5:1`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/tasks", "/surveys", "/rewards", "/me", "/points", "/tickets", "/notifications", "/brands/brand-cloudbean", "/tasks/campaign-haoshi-survey", "/rewards/redemption-cloudbean-latte"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const texts = await sceneryContrast(page);
      expect(texts.length, path).toBeGreaterThan(0);
      expect(texts.filter(({ ratio }) => ratio < 4.5), path).toEqual([]);
    }
  });
}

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
  for (const [name, path, text] of [["1-home", "/", "熱門兌點商品"], ["2-activities", "/tasks", "為你推薦"], ["3-mall", "/rewards", "全部商品"], ["7-surveys", "/surveys", "U 問卷"], ["8-brand", "/brands/brand-cloudbean", "門市"],
    ["4-me", "/me", "目前沒有未使用的票券。"], ["5-points", "/points", "點數扣除紀錄"], ["6-birthday", "/birthday", "生日快樂！"]]) {
    await page.goto(path);
    await expect(page.getByText(text).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: evidence(`member-palette/${name}.png`) });
  }
});
