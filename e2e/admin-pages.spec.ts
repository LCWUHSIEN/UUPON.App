import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { aiDialog, breakAi, draftFailed } from "./ai-failure";
import { demoAnswers } from "./facts";

/* 點鑽管理端其他頁（Prompt 5）：活動列表、AI 草稿、問卷摘要、品牌與門市、兌換紀錄。 */

const autumn = "campaign-cloudbean-autumn-survey";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const main = (page: Page) => page.getByRole("main");
const x = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!;

test("活動列表：標題在左、操作在右，列出任務性質，日期不折行", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin");
  const title = await x(page.getByRole("heading", { name: "活動", exact: true, level: 1 }));
  const add = await x(page.getByRole("link", { name: "新增活動" }));
  expect(add.x).toBeGreaterThan(title.x + 400);
  expect(Math.abs(add.y + add.height / 2 - title.y - title.height / 2)).toBeLessThan(12);
  await expect(page.getByRole("columnheader", { name: "任務性質" })).toBeVisible();
  const row = page.getByRole("row", { name: /好食堂午餐/ });
  await expect(row.getByRole("cell", { name: "指定消費" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const date = row.getByText(/^\d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2}$/);
  // 儲存格上下留白約 9px：一行約 33px，折成兩行會超過 50px
  expect((await x(date)).height).toBeLessThan(40);
  // 手機上改成卡片，不必左右捲動
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("活動列表沒有符合的活動時說明，並可以看全部活動", async ({ page }) => {
  await page.goto("/admin");
  // 沒有活動的狀態不列出，網址指定時仍會說明
  await expect(page.getByRole("button", { name: /^已下架/ })).toHaveCount(0);
  await page.goto("/admin?status=taken-down");
  await expect(main(page).getByText("沒有符合的活動。")).toBeVisible();
  await main(page).getByRole("button", { name: "看全部活動" }).click();
  await expect(page.getByRole("link", { name: "雲豆咖啡新品" })).toBeVisible();
});

test("用關鍵字產生活動：需求分組，說明自動發布的限制", async ({ page }) => {
  await page.goto("/admin/campaigns/generate");
  for (const name of ["品牌與關鍵字", "任務、期間與預算", "贈品（選填）", "文案與其他限制", "產生後怎麼處理"]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  await page.getByRole("button", { name: /這次改用自動發布/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("獎勵 × 名額不能超過預算")).toBeVisible();
  await expect(dialog.getByText("未通過時不會發布，停在待審核")).toBeVisible();
  await dialog.getByRole("button", { name: "維持人工審核" }).click();
  await expect(page.getByText("全部人工審核", { exact: true })).toBeVisible();
});

test("AI 失敗的說明與重試就在按鈕的位置，不用往上捲", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/campaigns/generate");
  await page.getByLabel("合作品牌").selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("關鍵字").fill("推廣冬季新品");
  await page.getByLabel("任務模板").selectOption({ label: "品牌問卷" });
  await page.getByLabel("開始日").fill("2026-12-20");
  await page.getByLabel("結束日").fill("2027-01-31");
  await page.getByLabel("預算（點）").fill("5000");
  await breakAi(page, "**/api/admin/campaign-candidates", draftFailed, "quota");
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await page.getByRole("dialog", { name: "有些欄位沒有填" }).getByRole("button", { name: "確認並產生" }).click();
  await aiDialog(page).getByRole("button", { name: "知道了" }).click();
  await expect(page.getByRole("button", { name: "重試" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "手動建立活動" })).toBeInViewport();
  await expect(page.getByRole("alert").filter({ hasText: "你填寫的內容與已產生的方案都已保留" })).toBeInViewport();
});

test("問卷摘要：每個重點可以各自展開原文，同時對照多個重點", async ({ page }) => {
  await page.goto(`/admin/campaigns/${autumn}`);
  const points = page.getByTestId("survey-summary").getByTestId(/^summary-point-/);
  await expect(points.first()).toBeVisible();
  for (const point of [points.nth(0), points.nth(1)]) {
    const toggle = point.getByRole("button", { name: /^查看原文/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(point.getByRole("button", { name: "收合原文" })).toHaveAttribute("aria-expanded", "true");
  }
  for (const point of [points.nth(0), points.nth(1)]) {
    await expect(point.getByTestId(/^survey-response-/).first()).toBeVisible();
  }
});

test("品牌與門市：操作在標題右側，按編輯後直接輸入；營業時間欄位有名稱", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/catalog");
  const title = await x(page.getByRole("heading", { name: "品牌與門市", level: 1 }));
  expect((await x(page.getByRole("button", { name: "新增品牌", exact: true }))).x).toBeGreaterThan(title.x + 400);
  await page.getByRole("button", { name: "門市", exact: true }).click();
  await page.getByRole("button", { name: "編輯 晴茶飲 士林店" }).click();
  await expect(page.getByLabel("門市名稱")).toBeFocused();
  await expect(page.getByLabel("門市名稱")).toBeInViewport();
  await expect(page.getByLabel("星期一開店")).toHaveValue(/^\d{2}:\d{2}$/);
  await page.getByLabel("地址").fill("臺北市士林區測試路 1 號");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已儲存" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "臺北市士林區測試路 1 號" })).toBeVisible();
});

test("兌換紀錄：空的時候說明下一步；有紀錄時可以依票券狀態篩選", async ({ page, request }) => {
  await page.goto("/admin/redemptions");
  await expect(main(page).getByText("目前沒有兌換紀錄。")).toBeVisible();

  const survey = "campaign-cloudbean-survey";
  expect((await request.post(`/api/admin/campaigns/${survey}/actions`, { data: { action: "approve-and-publish" } })).ok()).toBe(true);
  expect((await request.post(`/api/member/tasks/${survey}/survey`, { data: { answers: demoAnswers } })).ok()).toBe(true);
  await page.goto("/rewards/redemption-cloudbean-latte");
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByText("兌換成功")).toBeVisible();

  await page.goto("/admin/redemptions");
  await expect(page.getByRole("row", { name: /雲豆咖啡燕麥拿鐵兌換券/ })).toBeVisible();
  await page.getByRole("button", { name: "已使用" }).click();
  await expect(main(page).getByText("沒有符合的兌換紀錄。")).toBeVisible();
  await page.getByRole("button", { name: "未使用" }).click();
  await expect(page.getByRole("row", { name: /雲豆咖啡燕麥拿鐵兌換券/ })).toBeVisible();
});

test("會員端不下載點鑽管理端的程式", async ({ page }) => {
  const loaded: string[] = [];
  page.on("request", (r) => loaded.push(new URL(r.url()).pathname));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "首頁精選" })).toBeVisible();
  expect(loaded.filter((path) => path.includes("/admin/"))).toEqual([]);
});

test("390px：不用左右捲動就看得到活動狀態、編輯按鈕與開放題的回答", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const inside = async (l: ReturnType<Page["locator"]>) => {
    await expect(l).toBeVisible();
    const b = await x(l);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  };
  await page.goto("/admin");
  await inside(page.getByRole("row", { name: /好食堂午餐/ }).getByText("已發布", { exact: true }));
  await page.goto("/admin/catalog");
  await inside(page.getByRole("button", { name: "編輯 雲豆咖啡" }));
  await page.goto(`/admin/campaigns/${autumn}`);
  await page.getByRole("button", { name: /^問卷原文/ }).click();
  const row = page.getByTestId("survey-responses").getByTestId("survey-response-4");
  await inside(row.getByRole("cell").last());
});

test("各管理頁在各寬度都沒有整頁左右捲動", async ({ page }) => {
  for (const url of ["/admin", "/admin/campaigns/generate", "/admin/catalog", "/admin/redemptions", `/admin/campaigns/${autumn}`]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const width of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${url} ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
