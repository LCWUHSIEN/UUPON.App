import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { fact } from "./facts";

/* 會員首頁與分頁導覽（Prompt 4）：點數餘額、活動卡、適用門市與導覽尺寸。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const survey = "campaign-dailypick-survey";
const tabs = (page: Page) => page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link");

/** 讓一個活動有很多適用門市：只改瀏覽器收到的回應 */
async function withManyStores(page: Page) {
  const stores = Array.from({ length: 12 }, (_, i) => ({ id: `store-many-${i}`, name: `日日選物 第 ${i + 1} 門市` }));
  await page.route("**/api/member/home*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const c of json.campaigns) if (c.id === survey) c.stores = stores;
    await route.fulfill({ response, json });
  });
  await page.route(`**/api/member/tasks/${survey}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), stores } });
  });
  await page.route("**/api/member/brands/brand-dailypick", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.stores = [...stores, { id: "store-other", name: "不適用的門市" }].map((s) => ({ ...json.stores[0], ...s }));
    await route.fulfill({ response, json });
  });
}

test("活動卡：點空白處直接進入任務，品牌與門市從任務頁前往", async ({ page }) => {
  const card = page.getByTestId(`campaign-${survey}`);
  await page.goto("/");
  await expect(card).toContainText("品牌問卷");
  await expect(card).toContainText("+50 點");
  await card.getByText("分享你的環保習慣").click({ force: true });
  await expect(page).toHaveURL(new RegExp(`/tasks/${survey}$`));
  await fact(page, "品牌").getByRole("link", { name: "日日選物", exact: true }).click();
  await expect(page).toHaveURL(/\/brands\/brand-dailypick$/);
  await page.goBack();
  await fact(page, "適用門市").getByRole("link", { name: "日日選物 南港店" }).click();
  await expect(page).toHaveURL(/\/stores\/store-dailypick-nangang$/);
});

test("適用門市很多時，任務頁改成連結，只列出適用的門市", async ({ page }) => {
  await withManyStores(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/tasks/${survey}`);
  const stores = fact(page, "適用門市");
  await expect(stores).toBeVisible();
  await expect(stores.getByRole("link", { name: "日日選物 第 1 門市" })).toHaveCount(0);
  await stores.getByRole("link", { name: "共 12 間門市" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "適用門市（12 間）" })).toBeVisible();
  await expect(page.getByRole("link", { name: "日日選物 第 12 門市" })).toBeVisible();
  await expect(page.getByText("不適用的門市")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "會員端導覽" }).locator('[aria-current="page"]')).toHaveText(["U 問卷"]);
});

test("兌換項目也有適用門市頁", async ({ page }) => {
  await page.goto("/rewards/redemption-cloudbean-latte/stores");
  await expect(page.getByRole("heading", { level: 1, name: "適用門市（2 間）" })).toBeVisible();
  await page.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "雲豆咖啡 信義店" })).toBeVisible();
});

test("首頁依寬度排成一、二、三欄；640px 以上導覽在內容上方，以下固定在底部", async ({ page }) => {
  for (const [width, columns, top] of [[390, 1, false], [639, 1, false], [640, 2, true], [1023, 2, true], [1024, 3, true], [1440, 3, true]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const cards = page.getByTestId(/^campaign-/);
    await expect(cards.nth(3)).toBeVisible();
    const ys = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(ys.filter((y) => y === ys[0]), `${width}px`).toHaveLength(columns);
    const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
    const main = (await page.getByRole("main").boundingBox())!;
    if (top) expect(nav.y + nav.height).toBeLessThanOrEqual(main.y + 1);
    // 手機的導覽列貼齊畫面底部
    else expect(Math.round(nav.y + nav.height)).toBe(900);
  }
});

test("導覽項目至少 48px 高；捲到底時最後的內容不被導覽遮住", async ({ page }) => {
  for (const [width, height] of [[390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const tab of await tabs(page).all()) expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    const last = page.getByText(/更多任務請到/);
    await expect(last).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const box = (await last.boundingBox())!;
    const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
    // 手機直式的導覽在底部；橫放時在最上方
    if (nav.y > 0) expect(box.y + box.height).toBeLessThanOrEqual(nav.y);
    else expect(box.y).toBeGreaterThanOrEqual(nav.y + nav.height);
  }
});

test("這個類別沒有精選活動時，可以回到全部類別", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "咖啡", exact: true }).click();
  await expect(page.getByRole("main").getByText("這個類別目前沒有精選活動。")).toBeVisible();
  await page.getByRole("button", { name: "看全部類別" }).click();
  await expect(page.getByTestId(`campaign-${survey}`)).toBeVisible();
});
