import { execFileSync } from "node:child_process";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./test";
import { evidence } from "./evidence";
import { habitAnswers, switchMember } from "./facts";

/* 會員端的引導：0 點時怎麼拿到點數、商城篩選、問卷選項，以及手機的首屏。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const phone = { width: 390, height: 844 };
const habitSurvey = "campaign-dailypick-survey";
const earn50 = async (request: APIRequestContext) =>
  expect((await request.post(`/api/member/tasks/${habitSurvey}/survey`, { data: { answers: habitAnswers } })).ok()).toBe(true);

test("0 點時首頁引導去賺點數；今天就能拿的 70 點在首頁直接領取與簽到，不換頁", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  const balance = page.getByTestId("points-balance");
  await expect(balance.getByRole("link", { name: "去賺點數" })).toHaveAttribute("href", "/surveys");
  await expect(balance.getByRole("link", { name: "點數紀錄" })).toBeVisible();
  const ready = page.getByTestId("ready-rewards");
  await expect(ready.getByRole("heading", { name: "今天就能拿 70 點" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: evidence("member-guidance/1-home.png") });

  const bell = page.locator('main > a[href="/notifications"]');
  const unread = async () => Number((await bell.getAttribute("aria-label"))!.match(/\d+/)![0]);
  const before = await unread();
  await ready.getByRole("button", { name: "領取" }).click();
  await expect(ready.getByRole("status").filter({ hasText: "已領取生日禮，取得 50 點。" })).toBeVisible();
  await expect(page).toHaveURL("/");
  // 有點數後，主按鈕回到點數紀錄；剩下簽到的 20 點；生日禮的通知也消失
  await expect(balance).toContainText("50");
  await expect(balance.getByRole("link")).toHaveText(["點數紀錄"]);
  await expect(ready.getByRole("heading", { name: "今天就能拿 20 點" })).toBeVisible();
  await expect(ready.getByRole("button", { name: "領取" })).toHaveCount(0);
  await expect.poll(unread).toBe(before - 1);
  await page.screenshot({ path: evidence("instant-claim/1-home-gift.png") });

  await ready.getByRole("button", { name: "簽到" }).click();
  await expect(ready.getByRole("status").filter({ hasText: "簽到集滿，取得 20 點。" })).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(balance).toContainText("70");
  await expect(ready.getByRole("heading", { name: "今天的點數都拿到了" })).toBeVisible();
  await expect(ready.getByRole("button")).toHaveCount(0);
  await page.screenshot({ path: evidence("instant-claim/2-home-done.png") });

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(balance).toContainText("70");
  await expect(ready).toHaveCount(0);
  await page.goto("/me");
  await expect(page.getByRole("button", { name: "今天已簽到" })).toBeDisabled();
});

test("別的畫面已經領過生日禮時，首頁說明原因，不會重複發點", async ({ page, request }) => {
  await page.goto("/");
  const ready = page.getByTestId("ready-rewards");
  await expect(ready.getByRole("button", { name: "領取" })).toBeVisible();
  expect((await request.post("/api/member/birthday-gift/claim")).ok()).toBe(true);
  await ready.getByRole("button", { name: "領取" }).click();
  await expect(ready.getByRole("alert")).toHaveText("你已經領取今年的生日禮。");
  await expect(ready.getByRole("heading", { name: "今天就能拿 20 點" })).toBeVisible();
  await expect(page.getByTestId("points-balance")).toContainText("50");
});

test("商城可以篩選換得起的商品與類別，並依點數排序；從商品頁返回時保留", async ({ page, request }) => {
  await page.setViewportSize(phone);
  await page.goto("/rewards");
  const cards = page.getByTestId(/^redemption-/);
  const costs = async () => (await cards.locator(".ui-points").allTextContents()).map((t) => parseInt(t, 10));
  await expect(cards).toHaveCount(12);
  expect(await costs()).toEqual([...await costs()].sort((a, b) => a - b));
  await page.screenshot({ path: evidence("member-guidance/2-mall.png") });

  await page.getByLabel("我換得起").check();
  await expect(cards).toHaveCount(0);
  await expect(page.getByText("今天就能拿 70 點，拿到後可以換 10 件商品。", { exact: true })).toBeVisible();
  await page.screenshot({ path: evidence("member-guidance/3-mall-affordable.png") });

  await earn50(request);
  await page.reload();
  await expect(page.getByText("共 8 件商品")).toBeVisible();
  expect(Math.max(...await costs())).toBeLessThanOrEqual(50);
  await page.getByLabel("排序").selectOption({ label: "點數高到低" });
  expect(await costs()).toEqual([...await costs()].sort((a, b) => b - a));
  await page.getByRole("group", { name: "商品類別" }).getByRole("button", { name: "餐飲" }).click();
  await expect(page.getByText("共 2 件商品")).toBeVisible();
  await cards.first().getByRole("link").first().click();
  await expect(page).toHaveURL(/\/rewards\/redemption-haoshi/);
  await page.goBack();
  await expect(page.getByText("共 2 件商品")).toBeVisible();
  await expect(page.getByLabel("我換得起")).toBeChecked();
});

test("問卷選擇題直接列出這一題的選項，整列可點，也能用鍵盤選", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(`/tasks/${habitSurvey}`);
  const group = page.getByRole("group", { name: "你平常會自備購物袋或隨行杯嗎？" });
  await expect(group.locator("label")).toHaveText(["每次都會", "偶爾", "很少", "從不"]);
  for (const label of await group.locator("label").all()) expect((await label.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await group.locator("label", { hasText: "偶爾" }).click({ position: { x: 250, y: 20 } });
  await expect(group.getByLabel("偶爾")).toBeChecked();
  await page.keyboard.press("ArrowDown");
  await expect(group.getByLabel("很少")).toBeChecked();
  await page.screenshot({ path: evidence("member-guidance/4-survey.png"), fullPage: true });
  await page.getByLabel("有什麼會讓你更願意自備購物袋或隨行杯？").fill("有折扣");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByText("已取得 50 點，點數餘額 50 點。")).toBeVisible();
});

test("手機的展示列收成一行，點開才能切換會員；較寬的畫面直接顯示", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /^展示模式・小安/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("示範會員")).toBeHidden();
  expect((await page.getByRole("main").boundingBox())!.y).toBeLessThanOrEqual(36);
  await switchMember(page, "小樂");
  await expect(page.getByRole("button", { name: /^展示模式・小樂/ })).toBeVisible();
  await page.setViewportSize({ width: 820, height: 700 });
  await expect(toggle).toBeHidden();
  await expect(page.getByLabel("示範會員")).toBeVisible();
});

test("分頁標題寫出頁名，管理端和會員端分得出來", async ({ page }) => {
  for (const [path, title] of [
    ["/", "UUPON"], ["/tasks", "活動｜UUPON"], ["/rewards", "商城｜UUPON"], [`/tasks/${habitSurvey}`, "日日選物環保習慣｜UUPON"],
    ["/admin", "活動｜UUPON 點鑽管理端"],
  ]) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
  }
  // 站內換頁也會更新
  await page.goto("/tasks");
  await page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link", { name: "首頁" }).click();
  await expect(page).toHaveTitle("UUPON");
});

test("首頁輪播的圓點觸控範圍 44px", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const dots = page.locator(".ui-banner-controls button");
    await expect(dots).toHaveCount(5);
    for (const dot of await dots.all()) {
      const box = (await dot.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
});
