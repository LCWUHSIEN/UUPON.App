import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidence } from "./evidence";
import { fact } from "./facts";

/* 排程發布（ADR 0023）與新任務模板（ADR 0024、0025） */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const portrait = { width: 390, height: 844 };
const setNow = async (request: APIRequestContext, displayTime: string) =>
  expect((await request.put("/api/settings/display-time", { data: { displayTime } })).ok()).toBe(true);
const panel = (page: Page) => page.getByRole("region", { name: "狀態與審核" });
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

test("AI 產生離峰消費並排程：核准後顯示已排程，發布日出現預告，可以取消排程改期", async ({ page, request }) => {
  await page.goto("/admin/campaigns/generate");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("行銷目標").fill("午後咖啡時光");
  await page.getByLabel("任務模板").selectOption({ label: "離峰消費" });
  await page.getByLabel("發布日（選填）").fill("2027-01-02");
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-31");
  await page.getByRole("button", { name: "14 天" }).click();
  await expect(page.getByLabel("結束日")).toHaveValue("2027-01-13");
  await expect(page.getByText("發布日不能晚於開始日")).toBeVisible();
  await page.getByLabel("發布日（選填）").fill("2026-12-28");
  await expect(page.getByText("發布日不能晚於開始日")).toHaveCount(0);
  await expect(page.getByText("共 14 天。核准後將於 2026-12-28 發布，2026-12-31 開始。")).toBeVisible();
  await page.getByLabel("預算（點）").fill("4000");
  await page.getByLabel(/^限制/).fill("消費滿 120 元，13:30-16:30");
  await page.screenshot({ path: evidence("schedule/1-brief.png"), fullPage: true });
  await page.getByRole("button", { name: "產生草稿" }).click();

  await expect(page.getByLabel("時段開始")).toHaveValue("13:30");
  await expect(page.getByLabel("週一")).toBeChecked();
  await expect(page.getByLabel("週六")).not.toBeChecked();
  await page.screenshot({ path: evidence("schedule/2-draft.png"), fullPage: true });
  await panel(page).getByRole("button", { name: "核准並發布" }).click();
  await expect(panel(page).getByText("已排程", { exact: true })).toBeVisible();
  await expect(fact(page, "適用星期")).toHaveText("週一二三四五");
  await page.screenshot({ path: evidence("schedule/3-scheduled.png"), fullPage: true });
  const url = page.url();

  // 直式也能操作，不必左右捲動
  await page.setViewportSize(portrait);
  await noSideScroll(page);
  await page.screenshot({ path: evidence("schedule/3b-scheduled-portrait.png"), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto("/admin");
  await page.getByRole("radio", { name: "已排程" }).or(page.getByRole("button", { name: "已排程" })).first().click();
  await expect(page.getByText("2026-12-28 發布")).toHaveCount(2);
  await page.screenshot({ path: evidence("schedule/4-list.png"), fullPage: true });

  // 發布日到開始日之間：會員看得到預告，還不能驗證消費
  await setNow(request, "2026-12-28T10:00");
  await page.setViewportSize(portrait);
  await page.goto("/tasks");
  const card = page.getByTestId(/^campaign-/).filter({ hasText: "午後咖啡時光" });
  await expect(card.getByText("即將開始")).toBeVisible();
  await expect(card.getByText("2026-12-31 開始")).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: evidence("schedule/5-member-preview.png") });
  await card.getByRole("link", { name: /離峰消費：/ }).click();
  await expect(fact(page, "資格")).toHaveText("活動尚未開始");
  await expect(page.getByRole("button", { name: "驗證消費" })).toBeDisabled();

  // 會員還看不到時才能取消排程
  await page.goto(url);
  await expect(panel(page).getByRole("button", { name: "取消排程" })).toHaveCount(0);
  await setNow(request, "2026-12-20T10:00");
  await page.reload();
  await panel(page).getByRole("button", { name: "取消排程" }).click();
  await panel(page).getByLabel("取消排程原因").fill("改到元旦後");
  await panel(page).getByRole("button", { name: "確認取消排程" }).click();
  await expect(panel(page).getByText("草稿", { exact: true })).toBeVisible();
  await expect(page.getByLabel("發布日（選填）")).toHaveValue("2026-12-28");
});

test("開始日已過才核准：先提醒，再選擇今天開始或整段順延", async ({ page, request }) => {
  const id = "campaign-cloudbean-survey";
  await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action: "submit" } });
  await setNow(request, "2026-12-24T10:00");
  await page.goto("/admin");
  await expect(page.getByRole("row", { name: /雲豆咖啡新品/ }).getByText("已過發布日")).toBeVisible();
  await page.goto(`/admin/campaigns/${id}`);
  await panel(page).getByRole("button", { name: "核准並發布" }).click();
  await expect(panel(page).getByText("今天開始：2026-12-24 – 2027-01-01（9 天）")).toBeVisible();
  await page.screenshot({ path: evidence("schedule/6-late-start.png") });
  await expect(panel(page).getByText("整段順延：2026-12-24 – 2027-01-05（13 天）")).toBeVisible();
  await panel(page).getByRole("button", { name: "整段順延" }).click();
  await expect(panel(page).getByText("已發布", { exact: true })).toBeVisible();
  await expect(fact(page, "結束日")).toHaveText("2027-01-05");
});

test("會員完成離峰消費與好久不見；小樂看不到好久不見", async ({ page }) => {
  await page.setViewportSize(portrait);
  await page.goto("/tasks/campaign-sunnytea-off-peak");
  await expect(fact(page, "完成條件")).toContainText("週一二三四五 14:00–17:00");
  await page.getByLabel("選擇交易").selectOption("demo-pos-sunnytea");
  await page.getByRole("button", { name: "驗證消費" }).click();
  await expect(page.getByText("消費時間不在指定的星期或時段")).toBeVisible();
  await page.getByLabel("選擇交易").selectOption("demo-pos-sunnytea-offpeak");
  await page.getByRole("button", { name: "驗證消費" }).click();
  await expect(page.getByText("已取得 25 點。")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/1-off-peak.png"), fullPage: true });

  await page.goto("/tasks/campaign-dailypick-win-back");
  await page.getByLabel("選擇交易").selectOption("demo-pos-dailypick-return");
  await page.getByRole("button", { name: "驗證消費" }).click();
  await expect(page.getByText("已取得 50 點。")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/2-win-back.png"), fullPage: true });
});

test("用券回饋與好友同享：核銷或好友領取後，選擇紀錄領點", async ({ page, request }) => {
  const as = (member: string) => ({ "x-member": member });
  const redeem = async (itemId: string, expectedPoints: number) => {
    const res = await request.post("/api/member/redemptions", {
      headers: as("demo-friend"), data: { itemId, expectedPoints, requestId: crypto.randomUUID() },
    });
    return (await res.json()).ticketId as string;
  };
  const useId = await redeem("redemption-haoshi-soup", 15);
  const { ticket } = await (await request.get(`/api/member/tickets/${useId}`, { headers: as("demo-friend") })).json();

  await page.setViewportSize(portrait);
  await page.goto("/");
  await page.getByLabel(/示範會員/).selectOption("demo-friend");
  await page.goto("/tasks");
  await expect(page.getByText("日日選物好久不見")).toHaveCount(0);
  await page.goto("/tasks/campaign-haoshi-ticket-use");
  await expect(page.getByText("還沒有可以選擇的紀錄")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/3-ticket-use-empty.png"), fullPage: true });
  expect((await request.post(`/api/store/tickets/${ticket.code}/use`, { data: { storeId: "store-haoshi-neihu" } })).ok()).toBe(true);
  await page.reload();
  await page.getByLabel("選擇紀錄").selectOption({ index: 1 });
  await page.getByRole("button", { name: "領取點數" }).click();
  await expect(page.getByText("已取得 10 點。")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/4-ticket-use.png"), fullPage: true });

  const giftId = await redeem("redemption-sunnytea-oolong", 20);
  const gifted = await (await request.post(`/api/member/tickets/${giftId}/gift`, { headers: as("demo-friend"), data: {} })).json();
  const token = JSON.stringify(gifted).match(/"token":"([^"]+)"/)![1];
  expect((await request.post(`/api/member/gifts/${token}/claim`, { headers: as("demo-member") })).ok()).toBe(true);
  await page.goto("/tasks/campaign-sunnytea-gift-share");
  await page.getByLabel("選擇紀錄").selectOption({ index: 1 });
  await page.getByRole("button", { name: "領取點數" }).click();
  await expect(page.getByText("已取得 10 點。")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/5-gift-share.png"), fullPage: true });
  await noSideScroll(page);
});

test("每日簽到：一天一次，集滿天數才取得點數", async ({ page, request }) => {
  await page.setViewportSize(portrait);
  await setNow(request, "2026-12-19T10:00");
  await page.goto("/tasks/campaign-sunnytea-check-in");
  await expect(fact(page, "簽到進度")).toHaveText("2 / 3 天");
  await expect(page.getByRole("button", { name: "今天已簽到" })).toBeDisabled();
  await expect(page.getByText("再簽到 1 天就能領取點數，明天再來。")).toBeVisible();
  await page.screenshot({ path: evidence("new-tasks/6-check-in-progress.png"), fullPage: true });
  await setNow(request, "2026-12-20T10:00");
  await page.reload();
  await page.getByRole("button", { name: "今天簽到" }).click();
  await expect(page.getByText("簽到集滿 3 天，已取得 20 點，點數餘額 20 點。")).toBeVisible();
  await expect(fact(page, "資格")).toHaveText("已領取點數");
  await page.screenshot({ path: evidence("new-tasks/7-check-in-done.png"), fullPage: true });
  await noSideScroll(page);
});
