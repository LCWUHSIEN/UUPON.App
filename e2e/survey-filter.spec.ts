import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { evidence } from "./evidence";
import { habitAnswers } from "./facts";

/* U 問卷依品牌、品牌類別篩選與依點數排序（#77） */

test.beforeEach(() => {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
});

const bar = (page: Page) => page.getByRole("group", { name: "篩選與排序" });
const pick = (page: Page, label: string, option: string) => bar(page).getByLabel(label, { exact: true }).selectOption({ label: option });
const list = (page: Page) => page.getByRole("region", { name: "問卷清單" });
const cards = (page: Page) => list(page).getByTestId(/^campaign-/);
const names = (page: Page) => cards(page).getByRole("heading");

test("預設是推薦，畫面和原本一樣；改排序後只有一份清單，沒有遺漏或重複", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/surveys");
  await expect(bar(page).getByLabel("排序")).toHaveValue("recommended");
  await expect(page.getByRole("heading", { name: "為你推薦" })).toBeVisible();
  const before = page.getByTestId(/^(campaign|recommendation)-/);
  await expect(before).toHaveCount(6);
  const all = await before.getByRole("heading").allTextContents();

  await pick(page, "排序", "點數高到低");
  await expect(page).toHaveURL(/\/surveys\?sort=points$/);
  await expect(cards(page)).toHaveCount(6);
  for (const name of ["為你推薦", "精選", "更多問卷"]) await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  expect((await names(page).allTextContents()).sort()).toEqual(all.sort());
  const points = (await cards(page).allTextContents()).map((t) => Number(t.match(/\+(\d+) 點/)![1]));
  expect(points).toEqual([...points].sort((a, b) => b - a));
  await page.screenshot({ path: evidence("survey-filter/1-points.png") });
});

test("品牌與類別可以單獨或同時使用；沒有結果時說明原因，一鍵清除", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/surveys");
  await pick(page, "品牌", "晴茶飲");
  await expect(names(page)).toHaveText(["晴茶飲冬季新口味"]);
  await pick(page, "品牌類別", "飲料");
  await expect(names(page)).toHaveText(["晴茶飲冬季新口味"]);
  await page.screenshot({ path: evidence("survey-filter/2-brand.png") });
  await pick(page, "品牌類別", "餐飲");
  await expect(page.getByRole("heading", { name: "沒有符合條件的問卷。" })).toBeVisible();
  await page.screenshot({ path: evidence("survey-filter/3-empty.png") });
  await page.getByRole("button", { name: "清除條件" }).click();
  await expect(page).toHaveURL(/\/surveys$/);
  await expect(page.getByRole("heading", { name: "為你推薦" })).toBeVisible();
  await pick(page, "品牌類別", "餐飲");
  await expect(names(page)).toHaveText(["好食堂新菜色"]);
});

test("重新整理、返回連結與上一頁都保留條件；填完的問卷不再列出", async ({ page, request }) => {
  await page.goto("/surveys");
  await pick(page, "品牌", "日日選物");
  await pick(page, "排序", "點數高到低");
  await page.reload();
  await expect(bar(page).getByLabel("品牌", { exact: true }).locator("option:checked")).toHaveText("日日選物");
  await expect(names(page)).toHaveText(["日日選物環保習慣"]);

  await cards(page).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "日日選物環保習慣" })).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "返回 U 問卷" }).click();
  await expect(page).toHaveURL(/\/surveys\?brand=brand-dailypick&sort=points$/);
  await cards(page).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "日日選物環保習慣" })).toBeVisible();
  await page.goBack();
  await expect(names(page)).toHaveText(["日日選物環保習慣"]);

  expect((await request.post("/api/member/tasks/campaign-dailypick-survey/survey", { data: { answers: habitAnswers } })).ok()).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "沒有符合條件的問卷。" })).toBeVisible();
  await expect(bar(page).getByLabel("品牌", { exact: true }).locator("option:checked")).toHaveText("日日選物");
});

test("320 與 390 寬度可以操作；活動分頁不受影響", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/surveys");
    const selects = bar(page).getByRole("combobox");
    await expect(selects).toHaveCount(3);
    const boxes = await Promise.all((await selects.all()).map(async (s) => (await s.boundingBox())!));
    // 390 排成一排；320 換成兩排。每個都夠寬，文字放得下，也不超出畫面
    expect(new Set(boxes.map((b) => Math.round(b.y))).size, `${width}px 排數`).toBe(width === 390 ? 1 : 2);
    for (const b of boxes) {
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(112);
      expect(b.x + b.width).toBeLessThanOrEqual(width);
    }
    await page.screenshot({ path: evidence(`survey-filter/${width}.png`) });
    await pick(page, "排序", "點數高到低");
    await expect(cards(page)).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.goto("/tasks?sort=points&brand=brand-haoshi");
  await expect(page.getByRole("heading", { name: "為你推薦" })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByTestId(/^(campaign|recommendation)-/)).toHaveCount(6);
});
