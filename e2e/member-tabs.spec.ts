import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { demoAnswers } from "./facts";

/* 會員端五個分頁（ADR 0010）：順序、目前位置、問卷與其他任務分流，以及折抵搜尋沒有入口。 */

const tabNames = ["首頁", "活動", "U 問卷", "商城", "個人"];
const survey = "campaign-sunnytea-survey";
const purchase = "campaign-haoshi-purchase";
const latte = "redemption-cloudbean-latte";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const tabs = (page: Page) => page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link");
const currentTabs = (page: Page) => page.getByRole("navigation", { name: "會員端導覽" }).locator('[aria-current="page"]');

/** 會員完成問卷並兌換一張手搖飲券，回傳票券編號 */
async function earnTicket(request: APIRequestContext) {
  expect((await request.post(`/api/member/tasks/${survey}/survey`, {
    data: { answers: demoAnswers },
  })).ok()).toBe(true);
  const res = await request.post("/api/member/redemptions", {
    data: { requestId: "11111111-1111-4111-8111-111111111111", itemId: "redemption-sunnytea-milktea", expectedPoints: 30 },
  });
  expect(res.ok()).toBe(true);
  const { tickets } = await (await request.get("/api/member/tickets")).json();
  return tickets[0].id as string;
}

test("五個分頁依序是首頁、活動、U 問卷、商城、個人", async ({ page }) => {
  await page.goto("/");
  await expect(tabs(page)).toHaveText(tabNames);
});

test("每個子頁都標示正確的目前分頁", async ({ page, request }) => {
  const ticket = await earnTicket(request);
  const cases: [string, string][] = [
    ["/", "首頁"],
    ["/brands", "首頁"],
    ["/brands/brand-haoshi", "首頁"],
    ["/stores/store-haoshi-neihu", "首頁"],
    ["/tasks", "活動"],
    [`/tasks/${purchase}`, "活動"],
    ["/surveys", "U 問卷"],
    [`/tasks/${survey}`, "U 問卷"],
    ["/rewards", "商城"],
    [`/rewards/${latte}`, "商城"],
    ["/me", "個人"],
    ["/tickets", "個人"],
    [`/tickets/${ticket}`, "個人"],
    ["/points", "個人"],
    ["/tasks/completed", "個人"],
    ["/store-redeem", "個人"],
  ];
  for (const [path, tab] of cases) {
    await page.goto(path);
    await expect(currentTabs(page), path).toHaveText([tab]);
  }
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "折抵搜尋" })).toBeVisible();
  await expect(currentTabs(page)).toHaveCount(0);
});

test("問卷只在 U 問卷，其他任務只在活動；任務頁依種類返回", async ({ page }) => {
  const surveys = ["campaign-wheatfield-demo", "campaign-sunnytea-survey", "campaign-haoshi-survey", "campaign-dailypick-survey"];
  const others = ["campaign-wheatfield-purchase", "campaign-sunnytea-purchase", "campaign-haoshi-purchase", "campaign-dailypick-purchase"];
  const cards = (id: string) => page.locator(`[data-testid="campaign-${id}"], [data-testid="recommendation-${id}"]`);
  for (const [path, shown, hidden] of [["/surveys", surveys, others], ["/tasks", others, surveys]] as const) {
    await page.goto(path);
    for (const id of shown) await expect(cards(id).first()).toBeVisible();
    for (const id of hidden) await expect(cards(id)).toHaveCount(0);
  }
  await page.goto(`/tasks/${survey}`);
  await page.getByRole("link", { name: "返回 U 問卷" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "U 問卷" })).toBeVisible();
  await page.goto(`/tasks/${purchase}`);
  await page.getByRole("link", { name: "返回活動" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "活動" })).toBeVisible();
});

test("個人：可以到票券、點數紀錄、已完成的任務，並設定興趣", async ({ page }) => {
  await page.goto("/me");
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  for (const [link, heading] of [["我的票券", "我的票券"], ["點數紀錄", "點數"], ["已完成的任務", "已完成的任務"]]) {
    await page.goto("/me");
    await page.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
  }
  await page.goto("/me");
  await page.getByRole("button", { name: "感興趣的類別：尚未選擇" }).click();
  await page.getByRole("checkbox", { name: "飲料", exact: true }).check();
  await page.getByRole("button", { name: "儲存興趣" }).click();
  const interests = page.getByRole("button", { name: "感興趣的類別：飲料" });
  await expect(interests).toBeVisible();
  await page.reload();
  await interests.click();
  await expect(page.getByRole("checkbox", { name: "飲料", exact: true })).toBeChecked();
  await page.goto("/surveys");
  await expect(page.getByTestId(/^recommendation-/).first()).toHaveAttribute("data-testid", `recommendation-${survey}`);
});

test("會員端畫面沒有連到折抵搜尋的連結", async ({ page, request }) => {
  const ticket = await earnTicket(request);
  for (const path of ["/", "/tasks", "/surveys", `/tasks/${survey}`, `/tasks/${purchase}`, "/tasks/completed", "/rewards", `/rewards/${latte}`,
    "/me", "/tickets", `/tickets/${ticket}`, "/points", "/brands", "/brands/brand-haoshi", "/stores/store-haoshi-neihu", "/store-redeem"]) {
    await page.goto(path);
    // 等資料載入完，連結才會全部出現
    await page.waitForLoadState("networkidle");
    await expect(page.locator('a[href^="/search"]'), path).toHaveCount(0);
  }
});

for (const [width, height] of [[320, 700], [390, 844], [639, 900], [640, 900], [767, 900], [768, 900], [1023, 900], [1024, 900], [1280, 900], [1440, 900], [844, 390]]) {
  test(`${width}×${height}：分頁可見且可操作，頁面沒有橫向溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const [i, name] of tabNames.entries()) {
      await expect(tabs(page).nth(i)).toBeInViewport({ ratio: 1 });
      await tabs(page).nth(i).click();
      await expect(currentTabs(page)).toHaveText([name]);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
    }
  });
}
