import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { aiDialog, breakAi, searchFailed } from "./ai-failure";
import { evidence } from "./evidence";
import { demoAnswers } from "./facts";

/* 商城的「附近可兌換」：依位置與點數餘額列出商品。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const earn50 = async (request: APIRequestContext) =>
  expect((await request.post("/api/member/tasks/campaign-dailypick-survey/survey", { data: { answers: demoAnswers } })).ok()).toBe(true);
const cards = (page: Page) => page.getByTestId(/^redemption-/);
const place = (page: Page, name: string) => page.getByRole("group", { name: "從哪裡開始算距離" }).getByRole("button", { name });
const names = (page: Page) => cards(page).getByRole("heading").allTextContents();

test("從商城切換到附近可兌換：直接列出商品，點數足夠的在前；兌換後可查看票券，返回仍在同一個清單", async ({ page, request }) => {
  await earn50(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rewards");
  await page.getByRole("button", { name: "附近可兌換" }).click();
  await expect(page.getByText("10 公里內有 5 項商品，其中 2 項點數足夠")).toBeVisible();
  expect((await names(page)).slice(0, 2)).toEqual(["燕麥拿鐵兌換券", "珍珠奶茶兌換券"]);
  const latte = page.getByTestId("redemption-redemption-cloudbean-latte");
  await expect(latte).toContainText("0.4 公里・營業中");
  await expect(latte).toContainText("雲豆咖啡 信義店");
  await expect(page.getByTestId("redemption-redemption-cloudbean-beans").getByRole("button")).toHaveText("還差 10 點");
  await page.screenshot({ path: evidence("nearby/1-member-nearby.png"), fullPage: true });

  await place(page, "大安區").click();
  await expect(latte).toContainText("雲豆咖啡 大安店");

  await latte.getByRole("button", { name: "兌換" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "兌換成功，已扣除 40 點" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "繼續逛" }).click();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await expect(page.getByText(/1 項已有票券/)).toBeVisible();
  await latte.getByRole("link", { name: "查看票券" }).click();
  await expect(page).toHaveURL(/\/tickets\//);
  await page.goBack();
  await expect(page.getByText(/公里內有 5 項商品/)).toBeVisible();
});

test("我的位置：點選後才詢問定位；座標不出現在網址，只取到約 100 公尺", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 25.033541, longitude: 121.543021 });
  const sent: { url: string; body: string | null }[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/")) sent.push({ url: r.url(), body: r.postData() }); });
  await page.goto("/rewards?view=nearby");
  await expect(cards(page)).toHaveCount(5);
  expect(sent.some(({ body }) => body?.includes("lat"))).toBe(false);
  await place(page, "我的位置").click();
  await expect(page.getByTestId("redemption-redemption-cloudbean-latte")).toContainText("雲豆咖啡 大安店");
  await expect(place(page, "我的位置")).toHaveAttribute("aria-pressed", "true");
  expect(sent.at(-1)!.body).toContain('"lat":25.034,"lng":121.543');
  expect(sent.every(({ url }) => !url.includes("25.03"))).toBe(true);
});

test("附近沒有合作門市時說明原因，一鍵改看信義區", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 22.627, longitude: 120.301 });
  await page.goto("/rewards?view=nearby");
  await place(page, "我的位置").click();
  await expect(page.getByText("我的位置 10 公里內沒有可兌換的商品。示範門市都在台北市。")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole("button", { name: "改看信義區附近" }).click();
  await expect(cards(page)).toHaveCount(5);
  await expect(place(page, "信義區")).toHaveAttribute("aria-pressed", "true");
});

test("不允許定位時保留原本的清單，仍可選擇地區", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_ok, fail) => fail?.({ code: 1 } as GeolocationPositionError);
  });
  await page.goto("/rewards?view=nearby");
  await expect(cards(page)).toHaveCount(5);
  await place(page, "我的位置").click();
  await expect(page.getByText(/無法取得你的位置/)).toBeVisible();
  await expect(cards(page)).toHaveCount(5);
  await expect(place(page, "信義區")).toHaveAttribute("aria-pressed", "true");
  await place(page, "中山區").click();
  await expect(page.getByText(/無法取得你的位置/)).toHaveCount(0);
});

test("用一句話找：標明模擬 AI；AI 失敗時可改用關鍵字", async ({ page, request }) => {
  await page.goto("/rewards?view=nearby");
  await page.getByRole("button", { name: "用一句話找（AI 搜尋）" }).click();
  await expect(page.getByText(/目前為模擬 AI（規則對照），只驗證操作流程/)).toBeVisible();
  await page.getByLabel("想找什麼？").fill("附近哪裡可以用點數折抵咖啡？");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByText(/^AI 理解為：/)).toBeVisible();
  await expect(cards(page)).toHaveCount(2);
  await page.getByRole("button", { name: "看全部附近商品" }).click();
  await expect(cards(page)).toHaveCount(5);

  await breakAi(page, "**/api/member/nearby", searchFailed);
  await page.getByLabel("想找什麼？").fill("拿鐵");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(aiDialog(page)).toContainText(searchFailed);
  await aiDialog(page).getByRole("button", { name: "改用關鍵字搜尋" }).click();
  await expect(aiDialog(page)).toBeHidden();
  await expect(cards(page)).toHaveCount(1);
});

test("各寬度都沒有左右捲動", async ({ page }) => {
  await page.goto("/rewards?view=nearby");
  await expect(cards(page)).toHaveCount(5);
  for (const width of [320, 390, 640, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});

test("管理端活動清單：有回覆的問卷可以直接查看摘要", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/admin");
  await expect(page.getByRole("row", { name: /日日選物環保習慣/ })).toContainText("尚無回覆");
  await page.screenshot({ path: evidence("nearby/2-admin-list.png"), fullPage: true });
  await page.getByRole("link", { name: "查看摘要（18 則）" }).click();
  await expect(page.getByRole("heading", { name: "問卷摘要" })).toBeInViewport();
  await expect(page.getByTestId("survey-summary").getByTestId("summary-point-1")).toBeAttached();
});
