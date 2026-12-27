import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { setOperator, switchRole } from "./admin";
import { evidence } from "./evidence";

/* 管理端可用性：先看到待辦、找得到活動；已發布的先看成效；新增與下架時說明清楚。 */

const survey = "campaign-cloudbean-survey";
const published = "campaign-dailypick-survey";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const names = (page: Page) => page.getByRole("row").getByRole("link", { name: /^(?!查看)/ });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("活動清單：待辦排前面，標籤顯示數量；搜尋與品牌篩選看完活動返回時還在", async ({ page, request }) => {
  expect((await request.post(`/api/admin/campaigns/${survey}/actions`, { data: { actor: "E2E", action: "submit" } })).ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin");
  await expect(names(page).first()).toHaveText("雲豆咖啡新品");
  await expect(names(page).nth(1)).toHaveText("雲豆咖啡門市消費");
  const total = await names(page).count();
  await expect(page.getByRole("button", { name: `全部 ${total}`, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "待審核 1", exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /雲豆咖啡秋季飲品回饋/ })).toContainText("18／100");
  await page.screenshot({ path: evidence("admin-guidance/1-list.png") });

  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await expect(names(page)).toHaveCount(3);
  await page.getByLabel("搜尋活動").fill("新品");
  await expect(names(page)).toHaveText(["雲豆咖啡新品"]);
  await expect(page.getByRole("button", { name: "全部 1", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/q=/);
  await names(page).first().click();
  await page.getByRole("link", { name: "返回活動清單" }).click();
  await expect(names(page)).toHaveText(["雲豆咖啡新品"]);
  await expect(page.getByLabel("搜尋活動")).toHaveValue("新品");

  await page.getByLabel("搜尋活動").fill("沒有這個活動");
  await page.getByRole("button", { name: "看全部活動" }).click();
  await expect(names(page)).toHaveCount(total);
  await expect(page.getByLabel("搜尋活動")).toHaveValue("");
});

test("平板寬度保留表格，先隱藏任務性質與版位；手機才改成卡片並列出全部欄位", async ({ page }) => {
  await page.goto("/admin");
  await expect(names(page).first()).toBeVisible();
  for (const width of [768, 900, 1023]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.getByRole("columnheader", { name: "活動期間" })).toBeInViewport();
    await expect(page.getByRole("columnheader", { name: "版位" })).toHaveCount(0);
    const [a, b] = [(await names(page).nth(4).boundingBox())!, (await names(page).nth(5).boundingBox())!];
    expect(b.y - a.y, `${width}`).toBeLessThan(60);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (width === 900) await page.screenshot({ path: evidence("admin-guidance/2-list-tablet.png") });
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.getByRole("columnheader", { name: "版位" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("row", { name: /雲豆咖啡門市消費/ }).getByRole("cell", { name: "列表置頂" })).toBeVisible();
});

test("已發布的活動：最上面是參與概況；下架前說明影響，要填原因並確認", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/campaigns/campaign-cloudbean-autumn-survey");
  const stats = page.getByRole("region", { name: "參與概況" });
  for (const text of ["名額 100 人，還剩 82 人", "預算 2,000 點，已用 18%", "已結束"]) await expect(stats).toContainText(text);

  await page.goto(`/admin/campaigns/${published}`);
  await expect(stats).toContainText("42 天");
  expect((await stats.boundingBox())!.y).toBeLessThan((await page.getByRole("region", { name: "狀態與審核" }).boundingBox())!.y);
  await page.screenshot({ path: evidence("admin-guidance/3-detail.png") });
  await page.getByRole("button", { name: "下架", exact: true }).click();
  await expect(page.getByText("會員立刻看不到這個活動，還沒完成的人不能再參加。")).toBeVisible();
  await expect(page.getByText("已經完成的會員保留點數，不會收回。")).toBeVisible();
  const confirm = page.getByRole("button", { name: "確認下架" });
  await expect(confirm).toBeDisabled();
  await page.screenshot({ path: evidence("admin-guidance/4-take-down.png") });
  await page.getByLabel("下架原因").fill("品牌要求暫停");
  await confirm.click();
  await expect(page.getByRole("status").filter({ hasText: "已下架" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "複製為新活動" })).toBeVisible();
});

test("複製為新活動：帶入內容、日期要重填，建立草稿後才儲存；審核者不能複製", async ({ page, request }) => {
  const count = async () => (await (await request.get("/api/admin/campaigns")).json()).campaigns.length;
  const before = await count();
  await page.goto(`/admin/campaigns/${published}`);
  await page.getByRole("link", { name: "複製為新活動" }).click();
  await expect(page.getByText("已帶入「日日選物環保習慣」的內容，請重新填寫日期。")).toBeVisible();
  await expect(page.getByLabel("活動名稱", { exact: true })).toHaveValue("日日選物環保習慣（複製）");
  await expect(page.getByLabel("選擇題 1", { exact: true })).toHaveValue("你平常會自備購物袋或隨行杯嗎？");
  await expect(page.getByLabel("開始日", { exact: true })).toHaveValue("");
  expect(await count()).toBe(before);
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-25");
  await page.getByLabel("結束日", { exact: true }).fill("2027-01-10");
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page.getByText("已通過所有審核規則。")).toBeVisible();
  expect(await count()).toBe(before + 1);

  await page.goto(`/admin/campaigns/${published}`);
  await setOperator(page, "阿明");
  await switchRole(page, "審核者");
  await expect(page.getByRole("button", { name: "下架", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "複製為新活動" })).toHaveCount(0);
});

test("會員端預覽和會員看到的題目、選項相同，還沒儲存的修改也看得到", async ({ page }) => {
  await page.goto(`/admin/campaigns/${published}`);
  await page.getByRole("button", { name: "會員端預覽" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("你平常會自備購物袋或隨行杯嗎？")).toBeVisible();
  const options = await dialog.getByRole("radio").evaluateAll((all) => all.map((el) => el.parentElement!.textContent));
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await page.screenshot({ path: evidence("admin-guidance/5-preview.png") });
  await dialog.getByRole("button", { name: "關閉預覽" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto(`/tasks/${published}`);
  await expect(page.getByRole("radio")).toHaveCount(options.length);
  expect(await page.getByRole("radio").evaluateAll((all) => all.map((el) => el.parentElement!.textContent))).toEqual(options);

  await page.goto(`/admin/campaigns/${survey}`);
  await page.getByLabel(/^選擇題 1 的選項/).fill("想\n不想");
  await page.getByRole("button", { name: "會員端預覽" }).click();
  await expect(dialog.getByRole("radio")).toHaveCount(2);
});

test("新增表單：第一屏就是欄位，必填有標示，預算自動帶入且可以改", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto("/admin/campaigns/new");
  await expect(page.getByRole("link", { name: "返回活動清單" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "審核規則檢查" })).toHaveCount(0);
  await expect(page.getByLabel("活動名稱", { exact: true })).toBeInViewport();
  for (const name of ["活動名稱", "品牌", "活動文案", "任務模板", "開始日", "結束日", "獎勵點數", "名額", "預算（點）"]) {
    await expect(page.getByLabel(name, { exact: true }), name).toHaveAttribute("aria-required", "true");
  }
  await expect(page.getByLabel("版位（選填）")).not.toHaveAttribute("aria-required", "true");
  await page.getByLabel("獎勵點數", { exact: true }).fill("30");
  await page.getByLabel("名額", { exact: true }).fill("200");
  const budget = page.getByLabel("預算（點）", { exact: true });
  await expect(budget).toHaveValue("6000");
  await page.screenshot({ path: evidence("admin-guidance/6-form.png"), fullPage: true });
  await budget.fill("8000");
  await page.getByLabel("名額", { exact: true }).fill("100");
  await expect(budget).toHaveValue("8000");
});

test("各頁都能返回活動清單", async ({ page }) => {
  for (const path of ["/admin/campaigns/new", "/admin/campaigns/plan", "/admin/campaigns/generate", "/admin/campaigns/calendar", `/admin/campaigns/${published}`]) {
    await page.goto(path);
    await page.getByRole("link", { name: "返回活動清單" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  }
});
