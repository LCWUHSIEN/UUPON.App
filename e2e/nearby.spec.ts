import { execFileSync } from "node:child_process";
import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./test";
import { aiDialog, breakAi, shootDialog } from "./ai-failure";
import { evidence } from "./evidence";
import { habitAnswers, switchMember } from "./facts";

/* 商城的「附近可兌換」：依位置與點數餘額列出商品。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const earn50 = async (request: APIRequestContext) =>
  expect((await request.post("/api/member/tasks/campaign-dailypick-survey/survey", { data: { answers: habitAnswers } })).ok()).toBe(true);
const cards = (page: Page) => page.getByTestId(/^redemption-/);
/** 手機的位置，和測試位置「信義區」相同 */
const xinyi = { latitude: 25.0360, longitude: 121.5650 };
const allowLocation = async (context: BrowserContext, position: { latitude: number; longitude: number }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(position);
};
const names = (page: Page) => cards(page).getByRole("heading").allTextContents();

test("從商城切換到附近可兌換：直接列出商品，點數足夠的在前；兌換後可查看票券，返回仍在同一個清單", async ({ page, request, context }) => {
  await allowLocation(context, xinyi);
  await earn50(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rewards");
  await page.getByRole("button", { name: "附近可兌換" }).click();
  await expect(page.getByText("10 公里內有 14 項商品，其中 8 項點數足夠")).toBeVisible();
  expect((await names(page)).slice(0, 2)).toEqual(["燕麥拿鐵兌換券", "滷肉飯兌換券"]);
  const latte = page.getByTestId("redemption-redemption-cloudbean-latte");
  await expect(latte).toContainText("0.4 公里・營業中");
  await expect(latte).toContainText("雲豆咖啡 信義店");
  await expect(page.getByTestId("redemption-redemption-cloudbean-beans").getByRole("button")).toHaveText("還差 10 點");
  for (const area of ["我的位置", "信義區", "大安區", "中山區"]) await expect(page.getByRole("button", { name: area, exact: true })).toHaveCount(0);
  await page.screenshot({ path: evidence("nearby/1-member-nearby.png"), fullPage: true });

  await latte.getByRole("button", { name: "兌換" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("dialog").getByRole("status").filter({ hasText: "兌換成功，已扣除 40 點" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "繼續逛" }).click();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await expect(page.getByText(/1 項已有票券/)).toBeVisible();
  await latte.getByRole("link", { name: "查看票券" }).click();
  await expect(page).toHaveURL(/\/tickets\//);
  await page.goBack();
  await expect(page.getByText(/公里內有 14 項商品/)).toBeVisible();
});

test("切換到附近可兌換才詢問定位，並依會員的位置列出；座標不出現在網址，只取到約 100 公尺", async ({ page, context }) => {
  await allowLocation(context, { latitude: 25.033541, longitude: 121.543021 });
  const sent: { url: string; body: string | null }[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/")) sent.push({ url: r.url(), body: r.postData() }); });
  await page.goto("/rewards");
  await expect(cards(page).first()).toBeVisible();
  expect(sent.some(({ body }) => body?.includes("lat"))).toBe(false);
  await page.getByRole("button", { name: "附近可兌換" }).click();
  await expect(page.getByTestId("redemption-redemption-cloudbean-latte")).toContainText("雲豆咖啡 大安店");
  const nearby = sent.filter(({ url }) => url.endsWith("/api/member/nearby"));
  expect(nearby.length).toBeGreaterThan(0);
  for (const { body } of nearby) expect(body).toContain('"lat":25.034,"lng":121.543');
  expect(sent.every(({ url }) => !url.includes("25.03"))).toBe(true);
});

test("附近沒有合作門市時說明原因，可以改看信義區，也可以再改回我的位置", async ({ page, context }) => {
  await allowLocation(context, { latitude: 22.627, longitude: 120.301 });
  await page.goto("/rewards?view=nearby");
  await expect(page.getByText("我的位置 10 公里內沒有可兌換的商品。示範門市都在台北市。")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole("button", { name: "改看信義區附近" }).click();
  await expect(cards(page)).toHaveCount(14);
  await expect(page.getByText("目前列出信義區附近的商品。")).toBeVisible();
  await page.getByRole("button", { name: "改用我的位置" }).click();
  await expect(page.getByText(/沒有可兌換的商品/)).toBeVisible();
});

test("不允許定位時先列出信義區附近的商品，允許後可以再試一次", async ({ page, context }) => {
  await page.addInitScript(() => {
    const original = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    let denied = true;
    Object.assign(window, { allowLocation: () => { denied = false; } });
    navigator.geolocation.getCurrentPosition = (ok, fail, options) => (denied ? fail?.({ code: 1 } as GeolocationPositionError) : original(ok, fail, options));
  });
  await allowLocation(context, { latitude: 25.033541, longitude: 121.543021 });
  await page.goto("/rewards?view=nearby");
  await expect(page.getByText(/無法取得你的位置，先列出信義區附近的商品/)).toBeVisible();
  await expect(cards(page)).toHaveCount(14);
  await expect(page.getByTestId("redemption-redemption-cloudbean-latte")).toContainText("雲豆咖啡 信義店");
  await page.screenshot({ path: evidence("nearby/3-no-location.png") });
  await page.evaluate(() => (window as unknown as { allowLocation: () => void }).allowLocation());
  await page.getByRole("button", { name: "改用我的位置" }).click();
  await expect(page.getByTestId("redemption-redemption-cloudbean-latte")).toContainText("雲豆咖啡 大安店");
  await expect(page.getByText(/無法取得你的位置/)).toHaveCount(0);
});

test("會員還沒回應定位詢問時，可以先看信義區；之後才取得的位置不會蓋掉", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (ok) => Object.assign(window, { answer: () => ok({ coords: { latitude: 22.627, longitude: 120.301 } } as GeolocationPosition) });
  });
  await page.goto("/rewards?view=nearby");
  await expect(page.getByText(/正在取得你的位置/)).toBeVisible();
  await page.getByRole("button", { name: "先看信義區附近" }).click();
  await expect(cards(page)).toHaveCount(14);
  await page.evaluate(() => (window as unknown as { answer: () => void }).answer());
  await expect(cards(page)).toHaveCount(14);
  await expect(page.getByText("目前列出信義區附近的商品。")).toBeVisible();
});

const assistantFailed = "兌換助理暫時無法使用，請改用關鍵字搜尋。";
const openAssistant = async (page: Page, member?: string) => {
  await page.goto("/rewards?view=nearby");
  if (member) await switchMember(page, member);
  await page.getByRole("button", { name: "問兌換助理（AI）" }).click();
};

test("兌換助理：提問、追問、兌換組合裡的品項；AI 不會自己扣點", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAssistant(page, "小樂");
  await expect(page.getByText(/目前為模擬 AI，只能回答下面的範例提問，只驗證操作流程/)).toBeVisible();
  await expect(cards(page)).toHaveCount(14);
  await page.screenshot({ path: evidence("assistant/1-open.png"), fullPage: true });

  await page.getByRole("button", { name: "三個人中午各吃一個便當，點數夠嗎？" }).click();
  await expect(page.getByTestId("assistant-reply")).toContainText("三個雞腿便當要 240 點，可用 200 點，還差 40 點。");
  await expect(page.getByTestId("assistant-reply")).toContainText("查了：附近品項、點數組合");
  await expect(page.getByTestId("combo-1")).toContainText("好食堂 內湖店，可一次領齊");
  await expect(page.getByTestId("combo-1")).toContainText("180 點");
  await expect(page.getByText("組合的品項、份數與點數以平台計算卡片為準。")).toBeVisible();
  // 對話時只留回答推薦的品項
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByText("點數餘額 200 點")).toBeVisible();
  await page.screenshot({ path: evidence("assistant/2-answer.png"), fullPage: true });

  await page.getByRole("button", { name: "那至少留 50 點，怎麼換？" }).click();
  await expect(page.getByTestId("combo-1")).toContainText("150 點");
  await expect(page.getByTestId("combo-2")).toHaveCount(0);
  await expect(page.getByText(/^推薦過：/)).toBeVisible();
  await page.screenshot({ path: evidence("assistant/3-follow-up.png"), fullPage: true });

  // 同一品項可以換好幾份，每次都要確認
  const rice = page.getByTestId("redemption-redemption-haoshi-rice");
  for (const balance of [150, 100]) {
    await rice.getByRole("button", { name: "兌換" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "確認兌換" }).click();
    await expect(page.getByRole("dialog").getByText("兌換成功，已扣除 50 點。")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "繼續逛" }).click();
    await expect(page.getByText(`點數餘額 ${balance} 點`)).toBeVisible();
  }

  await page.getByRole("button", { name: "重新開始" }).click();
  await expect(page.getByTestId("assistant-reply")).toHaveCount(0);
  await expect(cards(page)).toHaveCount(14);
});

test("兌換助理失敗時跳出視窗並保留提問，可改用關鍵字搜尋", async ({ page }) => {
  await openAssistant(page);
  await breakAi(page, "**/api/member/assistant", assistantFailed);
  await page.getByLabel("想怎麼用點數？").fill("拿鐵");
  await page.getByRole("button", { name: "問助理" }).click();
  await expect(aiDialog(page)).toContainText(assistantFailed);
  await shootDialog(page, evidence("assistant/4-failed.png"));
  await aiDialog(page).getByRole("button", { name: "改用關鍵字搜尋" }).click();
  await expect(aiDialog(page)).toBeHidden();
  await expect(page.getByLabel("想怎麼用點數？")).toHaveValue("拿鐵");
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("button", { name: "看全部附近商品" }).click();
  await expect(cards(page)).toHaveCount(14);
});

test("各寬度都沒有左右捲動", async ({ page }) => {
  await page.goto("/rewards?view=nearby");
  await expect(cards(page)).toHaveCount(14);
  for (const width of [320, 390, 640, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});

test("管理端活動清單：有回覆的問卷可以直接查看摘要", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/admin");
  await expect(page.getByRole("row", { name: /日日選物環保習慣/ })).toContainText("0／150");
  await page.screenshot({ path: evidence("nearby/2-admin-list.png"), fullPage: true });
  await page.getByRole("link", { name: "查看摘要" }).click();
  await expect(page.getByRole("heading", { name: "問卷摘要" })).toBeInViewport();
  await expect(page.getByTestId("survey-summary").getByTestId("summary-point-1")).toBeAttached();
});
