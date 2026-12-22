import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { fact } from "./facts";

/* 活動編輯頁（Prompt 5）：不用捲動，就知道活動狀態、未通過的規則和下一步。 */

const survey = "campaign-cloudbean-survey";
const published = "campaign-haoshi-purchase";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function submit(request: APIRequestContext) {
  const res = await request.post(`/api/admin/campaigns/${survey}/actions`, { data: { actor: "E2E", action: "submit" } });
  expect(res.ok()).toBe(true);
}

async function open(page: Page, id: string, role: "點鑽人員" | "審核者") {
  await page.goto(`/admin/campaigns/${id}`);
  // 767px 以下展示控制是收合的
  const toggle = page.getByRole("button", { name: /^展示控制/ });
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  await page.getByLabel("角色", { exact: true }).selectOption({ label: role });
}

const panel = (page: Page) => page.getByRole("region", { name: "狀態與審核" });
const form = (page: Page) => page.getByRole("region", { name: "活動內容" });
const box = async (l: Locator) => (await l.boundingBox())!;

async function expectOnScreen(page: Page, l: Locator) {
  await expect(l).toBeVisible();
  const b = await box(l);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
}

for (const [state, id, role, actions] of [
  ["草稿", survey, "點鑽人員", ["送審", "取消"]],
  ["草稿", survey, "審核者", ["取消"]],
  ["待審核", survey, "點鑽人員", ["取消"]],
  ["待審核", survey, "審核者", ["核准並發布", "退回", "取消"]],
  ["已發布", published, "點鑽人員", ["下架"]],
  ["已發布", published, "審核者", ["下架"]],
] as const) {
  test(`1280×900，${role}開啟${state}的活動：第一屏看得到狀態、規則檢查結果與操作，捲動後仍在`, async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    if (state === "待審核") await submit(request);
    await open(page, id, role);
    const side = panel(page);
    await expect(side.getByRole("button")).toHaveText([...actions]);
    const parts = [side.getByText(state, { exact: true }), side.getByText("已通過所有審核規則。"), ...await side.getByRole("button").all()];
    for (const part of parts) await expectOnScreen(page, part);
    // 捲到表單最下面，側欄仍固定在畫面上
    await page.evaluate(() => {
      const content = document.querySelector('[aria-label="活動內容"]')!;
      window.scrollTo(0, content.getBoundingClientRect().bottom + window.scrollY - window.innerHeight);
    });
    for (const part of parts) await expectOnScreen(page, part);
  });
}

test("版面：1024px 以上側欄在右；以下移到表單上方；767px 以下欄位改單欄", async ({ page }) => {
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, survey, "點鑽人員");
    const [side, content] = [await box(panel(page)), await box(form(page))];
    expect(side.x).toBeGreaterThanOrEqual(content.x + content.width);
  }
  for (const width of [1023, 768, 767, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const [side, content] = [await box(panel(page)), await box(form(page))];
    expect(side.y + side.height).toBeLessThanOrEqual(content.y);
  }
  const sameRow = async () => {
    const [start, end] = [page.getByLabel("開始日", { exact: true }), page.getByLabel("結束日", { exact: true })];
    return Math.abs((await box(start)).y - (await box(end)).y) < 4;
  };
  await page.setViewportSize({ width: 768, height: 900 });
  expect(await sameRow()).toBe(true);
  await page.setViewportSize({ width: 767, height: 900 });
  expect(await sameRow()).toBe(false);
});

test("各寬度整頁沒有左右捲動，操作按鈕按得到", async ({ page, request }) => {
  await submit(request);
  for (const id of [survey, published]) {
    await open(page, id, "審核者");
    for (const [width, height] of [[320, 700], [390, 844], [640, 900], [767, 900], [768, 900], [844, 390], [1023, 900], [1024, 900], [1280, 900], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${id} ${width}`).toBeLessThanOrEqual(0);
      await panel(page).getByRole("button").first().click({ trial: true });
    }
  }
});

test("不能修改時：用清單顯示內容並說明原因，不顯示停用的表單", async ({ page, request }) => {
  await open(page, published, "審核者");
  const content = form(page);
  await expect(content.getByText("已發布的活動不能修改。")).toBeVisible();
  await expect(fact(page, "活動名稱")).toHaveText("好食堂午餐");
  await expect(fact(page, "最低消費金額（元）")).toHaveText(/^\d+$/);
  await expect(content.locator("input, select, textarea, button")).toHaveCount(0);

  await submit(request);
  await open(page, survey, "點鑽人員");
  await expect(content.getByText("待審核的活動只有審核者能修改。")).toBeVisible();
  await expect(content.getByRole("listitem").filter({ hasText: "你想試喝季節新品嗎？" })).toBeVisible();
  await expect(content.locator("input, select, textarea, button")).toHaveCount(0);
  await page.getByLabel("角色", { exact: true }).selectOption({ label: "審核者" });
  await expect(content.getByLabel("活動名稱", { exact: true })).toBeEnabled();
});

test("有未儲存的修改：不能操作並說明原因；儲存按鈕留在畫面上，儲存後規則檢查更新", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, survey, "點鑽人員");
  await page.getByLabel("預算（點）", { exact: true }).fill("1");
  const side = panel(page);
  await expect(side.getByText("請先儲存修改，再進行操作。")).toBeVisible();
  await expect(side.getByRole("button", { name: "送審" })).toBeDisabled();
  const save = page.getByRole("button", { name: "儲存修改" });
  await expectOnScreen(page, save);
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "已儲存" })).toBeVisible();
  await expect(side.getByText(/超過預算 1 點/)).toBeVisible();
  await expect(side.getByText("請先修正未通過的規則", { exact: false })).toBeVisible();
  await expect(side.getByRole("button", { name: "送審" })).toBeEnabled();
});

test("找不到活動時顯示錯誤，不顯示空白的新增表單", async ({ page }) => {
  await page.goto("/admin/campaigns/no-such-campaign");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "建立草稿" })).toHaveCount(0);
});
