import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { fact } from "./facts";

/* 活動、U 問卷、商城、個人與票券頁（Prompt 4）：會員第一眼要看到的內容與下一步。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const surveys = { "campaign-sunnytea-survey": 30, "campaign-dailypick-survey": 50, "campaign-haoshi-survey": 30, "campaign-wheatfield-demo": 30 };

async function completeSurveys(request: APIRequestContext) {
  for (const id of Object.keys(surveys)) {
    const { questions } = await (await request.get(`/api/member/tasks/${id}`)).json();
    const answers = questions.map((q: { index: number; kind: string }) =>
    q.kind === "text" ? { questionIndex: q.index, text: "希望口味淡一點" } : { questionIndex: q.index, optionId: "interested" });
    expect((await request.post(`/api/member/tasks/${id}/survey`, { data: { answers } })).ok()).toBe(true);
  }
}
async function redeem(request: APIRequestContext, itemId: string, expectedPoints: number) {
  const res = await request.post("/api/member/redemptions", { data: { requestId: crypto.randomUUID(), itemId, expectedPoints } });
  expect(res.ok()).toBe(true);
  return (await res.json()).ticketId as string;
}
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("390px 時，活動與 U 問卷第一張卡的標題在第一屏", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/tasks", "/surveys"]) {
    await page.goto(path);
    const title = page.getByTestId(/^recommendation-/).first().getByRole("heading");
    await expect(title).toBeInViewport({ ratio: 1 });
    const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
    const box = (await title.boundingBox())!;
    expect(box.y + box.height, path).toBeLessThanOrEqual(nav.y);
  }
});

test("問卷都填完後，U 問卷引導會員到活動", async ({ page, request }) => {
  await completeSurveys(request);
  await page.goto("/surveys");
  await expect(page.getByRole("main").getByText("目前沒有可以填的問卷。")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "看看活動" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "活動" })).toBeVisible();
});

test("個人：先看到點數餘額與未使用票券；用過的票券排在後面", async ({ page, request }) => {
  await page.goto("/me");
  await expect(page.getByRole("main").getByText("目前沒有未使用的票券。")).toBeVisible();
  await completeSurveys(request); // 140 點
  const used = await redeem(request, "redemption-sunnytea-milktea", 30);
  expect((await request.post(`/api/store/tickets/${used}/use`, { data: { storeId: "store-sunnytea-shilin" } })).ok()).toBe(true);
  await redeem(request, "redemption-cloudbean-latte", 40);

  await page.goto("/me");
  await expect(page.getByText("點數餘額 70 點")).toBeVisible();
  await expect(page.getByRole("link", { name: "雲豆咖啡燕麥拿鐵兌換券" })).toBeVisible();
  await expect(page.getByRole("link", { name: "晴茶飲珍珠奶茶兌換券" })).toHaveCount(0);

  await page.goto("/tickets");
  await expect(page.getByTestId(/^ticket-/)).toHaveCount(2);
  await expect(page.getByTestId(/^ticket-/).nth(0)).toContainText("雲豆咖啡燕麥拿鐵兌換券");
  await expect(page.getByTestId(/^ticket-/).nth(1)).toContainText("已使用");
});

test("從我的票券最多點三下就到 Google 地圖導航", async ({ page, request }) => {
  await completeSurveys(request);
  await redeem(request, "redemption-cloudbean-latte", 40);
  await page.goto("/tickets");
  await page.getByRole("link", { name: "雲豆咖啡燕麥拿鐵兌換券" }).click();
  await expect(fact(page, "兌換扣除")).toHaveText("40 點");
  await page.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("link", { name: "Google 地圖導航" })).toBeVisible();
});

test("只用鍵盤：填問卷累點、兌換票券、到門市核銷", async ({ page }) => {
  /** 一直按 Tab，直到焦點落在指定名稱的元件；找不到就失敗 */
  const tabTo = async (name: string) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return el?.getAttribute("aria-label") ?? (el?.labels?.length ? el.labels[0].textContent : el?.textContent) ?? "";
      });
      if (focused.trim() === name) return;
    }
    throw new Error(`按 Tab 走不到「${name}」`);
  };
  await page.goto("/surveys");
  await expect(page.getByTestId("recommendation-campaign-dailypick-survey")).toBeVisible();
  await tabTo("品牌問卷：日日選物環保習慣");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "提交問卷" })).toBeVisible();
  await tabTo("你平常會自備購物袋或隨行杯嗎？");
  await page.keyboard.press("ArrowDown");
  await tabTo("有什麼會讓你更願意自備購物袋或隨行杯？");
  await page.keyboard.type("bring my own cup");
  await tabTo("提交問卷");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();

  await page.goto("/rewards/redemption-sunnytea-milktea");
  await expect(page.getByRole("button", { name: "確認兌換" })).toBeEnabled();
  await tabTo("確認兌換");
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await tabTo("查看票券");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "前往門市核銷（展示）" })).toBeVisible();
  await tabTo("前往門市核銷（展示）");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("本門市").getByRole("option", { name: "晴茶飲 士林店" })).toBeAttached();
  await tabTo("本門市");
  for (let i = 0; i < 10 && (await page.getByLabel("本門市").inputValue()) !== "store-sunnytea-shilin"; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel("本門市")).toHaveValue("store-sunnytea-shilin");
  await tabTo("確認核銷");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "核銷成功" })).toBeVisible();
});

for (const width of [320, 390, 430]) {
  test(`${width}px：會員端各頁沒有橫向捲動，文字放大到 200% 也沒有`, async ({ page, request }) => {
    test.setTimeout(90_000);
    await completeSurveys(request);
    const ticket = await redeem(request, "redemption-cloudbean-latte", 40);
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/tasks", "/surveys", "/rewards", "/me", "/tickets", `/tickets/${ticket}`, "/points", "/tasks/completed",
      "/tasks/campaign-haoshi-purchase", "/tasks/campaign-haoshi-survey", "/rewards/redemption-cloudbean-latte", "/brands", "/stores/store-cloudbean-xinyi", "/store-redeem"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await noOverflow(page);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await noOverflow(page);
    }
  });
}
