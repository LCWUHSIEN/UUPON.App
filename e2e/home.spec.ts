import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 會員首頁（ADR 0038）：點數、立即累點、熱門兌點商品、品牌圖卡。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const earn = (page: Page) => page.getByRole("region", { name: "立即累點" });
const rows = (page: Page) => earn(page).getByRole("listitem");

/** 第 count 列完整在畫面內，而且在底部導覽列上方 */
async function expectAboveNav(page: Page, count: number) {
  await expect(rows(page)).toHaveCount(count);
  const last = (await rows(page).nth(count - 1).boundingBox())!;
  const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(nav.y);
}

test("區塊依序是點數、立即累點、熱門兌點商品、品牌圖卡；沒有類別篩選與首頁精選", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["立即累點", "熱門兌點商品", "合作品牌"]);
  await expect(page.getByRole("group", { name: "品牌類別" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "熱門兌點商品" }).getByRole("listitem")).toHaveCount(3);
  const tiles = page.getByRole("list", { name: "品牌圖卡" }).getByRole("listitem");
  await expect(tiles).toHaveCount(6);
  await page.getByRole("link", { name: "看全部品牌" }).click();
  await expect(page).toHaveURL(/\/brands$/);
});

test("390×664 不必捲動就看完立即累點；含生日禮的四列也一樣", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/");
  await expect(rows(page).first()).toContainText("生日禮");
  await expectAboveNav(page, 4);
  await page.screenshot({ path: evidence("home/390x664-birthday.png") });
  await earn(page).getByRole("button", { name: "領取" }).click();
  await expect(earn(page)).toContainText("已領取生日禮");
  await expect(rows(page)).toHaveCount(3);
  await page.reload();
  await expectAboveNav(page, 3);
  await page.screenshot({ path: evidence("home/390x664.png") });
});

test("立即累點列出兩份問卷與簽到；首頁直接簽到", async ({ page }) => {
  await page.goto("/");
  await expect(rows(page)).toHaveText([/生日禮/, /日日選物環保習慣.*2 題.*\+50 點/, /.*1 題.*\+30 點/, /每日簽到.*已簽到 6／7 天/]);
  await earn(page).getByRole("button", { name: "簽到" }).click();
  await expect(rows(page).last()).toContainText("已簽到 7／7 天");
  await expect(earn(page).getByRole("button", { name: "今天已簽到" })).toBeDisabled();
  await earn(page).getByRole("link", { name: "日日選物環保習慣" }).click();
  await expect(page).toHaveURL(/\/tasks\/campaign-dailypick-survey$/);
});

test("容易的問卷都做完時指向其他活動", async ({ page }) => {
  // 先讀一次再固定回應：頁面可能取消並重新送出同一個請求
  const home = await (await page.request.get("/api/member/home")).json();
  await page.route("**/api/member/home", (route) => route.fulfill({ json: { ...home, easyTasks: [] } }));
  await page.goto("/");
  await earn(page).getByRole("link", { name: "看看其他活動" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
});

test("平板與電腦寬度沒有水平捲動", async ({ page }) => {
  for (const width of [768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("list", { name: "品牌圖卡" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
  }
});

test("320 與 390 寬度沒有水平捲動，文字不截斷；商品三個並排、品牌兩兩並排", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(rows(page)).toHaveCount(4);
    await expect(page.getByRole("list", { name: "品牌圖卡" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
    const tops = async (items: ReturnType<Page["locator"]>) => (await items.evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top))));
    const popular = await tops(page.getByRole("region", { name: "熱門兌點商品" }).getByRole("listitem"));
    expect(new Set(popular).size, `${width}px 商品`).toBe(1);
    const brands = await tops(page.getByRole("list", { name: "品牌圖卡" }).getByRole("listitem"));
    expect(brands.filter((y) => y === brands[0]), `${width}px 品牌`).toHaveLength(2);
    const clipped = await page.locator(".ui-earn-title, .ui-earn-note, .ui-brand-tile-title")
      .evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline").length);
    expect(clipped, `${width}px`).toBe(0);
    await page.screenshot({ path: evidence(`home/${width}.png`), fullPage: true });
  }
});

test("品牌圖卡介紹品牌：商標與情境圖載得出來，不放任務或點數，點了進入品牌頁", async ({ page }) => {
  await page.goto("/");
  const list = page.getByRole("list", { name: "品牌圖卡" });
  await expect(list.getByRole("listitem")).toHaveCount(6);
  const images = list.locator("img");
  await expect(images).toHaveCount(12);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(list).not.toContainText(/問卷|指定消費|\d+ 點/);
  for (const link of await list.getByRole("link").all()) expect(await link.getAttribute("href")).toMatch(/^\/brands\/brand-/);
  await list.getByRole("link", { name: "晴茶飲" }).click();
  await expect(page).toHaveURL(/\/brands\/brand-sunnytea$/);
});

test("熱門兌點商品：圖片上不疊商標，點商品到商品頁，查看全部到商城", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "熱門兌點商品" });
  const items = section.getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText("40 點");
  // 每個商品只有商品圖和點數圖示
  for (const item of await items.all()) await expect(item.locator("img")).toHaveCount(2);
  await section.getByRole("link", { name: "雲豆咖啡燕麥拿鐵兌換券" }).click();
  await expect(page).toHaveURL(/\/rewards\/redemption-cloudbean-latte$/);
  await page.goBack();
  await section.getByRole("link", { name: "查看全部" }).click();
  await expect(page).toHaveURL(/\/rewards$/);
});

/* 以下原本在首頁檢查，元件移到別頁後在那裡繼續檢查 */

test("品牌目錄的類別依字數由少到多排列，選了只列出那一類的品牌", async ({ page }) => {
  await page.goto("/brands");
  const chips = page.getByRole("group", { name: "品牌類別" }).getByRole("button");
  await expect(chips).toHaveCount(8);
  for (const [i, name] of ["全部", "咖啡", "餐飲", "飲料", "美妝", "汽車", "烘焙甜點", "生活零售"].entries()) await expect(chips.nth(i)).toHaveAccessibleName(name);
  await page.getByRole("button", { name: "飲料" }).click();
  await expect(page.getByRole("link", { name: "晴茶飲" })).toBeVisible();
  await expect(page.getByRole("link", { name: "好食堂" })).toHaveCount(0);
});

test("活動卡的點數只標一次，說明在逗點後換行", async ({ page }) => {
  const brand = await (await page.request.get("/api/member/brands/brand-haoshi")).json() as { campaigns: { id: string; copy: string }[] };
  brand.campaigns.find((c) => c.id === "campaign-haoshi-survey")!.copy = "前半句，後半句";
  await page.route("**/api/member/brands/brand-haoshi", (route) => route.fulfill({ json: brand }));
  await page.goto("/brands/brand-haoshi");
  const card = page.getByTestId("campaign-campaign-haoshi-survey");
  const [first, second] = [card.getByText("前半句，", { exact: true }), card.getByText("後半句", { exact: true })];
  await expect(first).toBeVisible();
  expect((await card.textContent())!.match(/\d+ 點/g)).toHaveLength(1);
  const [above, below] = [(await first.boundingBox())!, (await second.boundingBox())!];
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height - 1);
  expect(below.x).toBeCloseTo(above.x, 0);
});
