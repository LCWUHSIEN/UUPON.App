import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { evidence } from "./evidence";
import { fact } from "./facts";
import { expect, test } from "./test";

/* 贈品資訊、品牌語氣與活動文案字數（#79） */

const survey = "campaign-cloudbean-survey";
const pickup = "到信義店出示完成畫面領取，送完為止";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("填寫贈品：沒填齊時提示並擋下發布，填齊後會員在活動頁看到，複製活動也帶入", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/campaigns/${survey}`);
  const side = page.getByRole("region", { name: "狀態與審核" });
  const save = page.getByRole("button", { name: "儲存修改" });

  await page.getByLabel("贈品名稱", { exact: true }).fill("雲豆隨行杯");
  const content = page.getByRole("region", { name: "活動內容" });
  await expect(content.getByText("贈品資訊要填齊，還缺少：數量、領取方式")).toBeVisible();
  await save.click();
  await expect(side.getByText("贈品資訊要填齊，還缺少：數量、領取方式")).toBeVisible();
  await side.getByRole("button", { name: "核准並發布" }).click();
  await expect(side.getByText("未通過審核規則")).toBeVisible();

  await page.getByLabel("贈品數量", { exact: true }).fill("100");
  await page.getByLabel("贈品領取方式", { exact: true }).fill(pickup);
  await expect(content.getByText(/贈品資訊要填齊/)).toHaveCount(0);
  await save.click();
  await expect(side.getByText("已通過所有審核規則。")).toBeVisible();
  await page.getByLabel("贈品名稱", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: evidence("giveaway/admin-giveaway.png") });

  await page.getByRole("button", { name: "會員端預覽" }).click();
  await expect(page.getByRole("dialog").getByText("雲豆隨行杯，共 100 份")).toBeVisible();
  await page.getByRole("button", { name: "關閉預覽" }).click();

  await side.getByRole("button", { name: "核准並發布" }).click();
  await expect(side.getByText("已核准並發布")).toBeVisible();
  await side.getByRole("link", { name: "複製為新活動" }).click();
  await expect(page.getByText("已帶入「雲豆咖啡新品」的內容", { exact: false })).toBeVisible();
  await expect(page.getByLabel("贈品名稱", { exact: true })).toHaveValue("雲豆隨行杯");
  await expect(page.getByLabel("贈品數量", { exact: true })).toHaveValue("100");
  await expect(page.getByLabel("贈品領取方式", { exact: true })).toHaveValue(pickup);

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/tasks/${survey}`);
    await expect(fact(page, "贈品")).toHaveText("雲豆隨行杯，共 100 份");
    await expect(fact(page, "領取方式")).toHaveText(pickup);
    expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: evidence("giveaway/member-giveaway-390.png"), fullPage: true });
});

test("沒有贈品的活動：會員活動頁不顯示贈品欄位", async ({ page }) => {
  await page.goto("/tasks/campaign-haoshi-survey");
  await expect(fact(page, "獎勵")).toBeVisible();
  await expect(page.getByText("贈品")).toHaveCount(0);
});

test("活動文案輸入時顯示字數，超過 200 字時說明", async ({ page }) => {
  await page.goto(`/admin/campaigns/${survey}`);
  const copy = page.getByLabel("活動文案", { exact: true });
  await copy.fill("字".repeat(200));
  await expect(page.getByText("200／200 字")).toBeVisible();
  await expect(page.getByText(/活動文案最多 200 字/)).toHaveCount(0);
  await copy.fill("字".repeat(201));
  await expect(page.getByText("活動文案最多 200 字，目前 201 字")).toBeVisible();
});

test("品牌語氣可以填寫並保留", async ({ page }) => {
  await page.goto("/admin/catalog");
  const edit = page.getByRole("button", { name: "編輯 麥穗烘焙所" });
  const voice = page.getByLabel("品牌語氣（選填）", { exact: true });
  await edit.click();
  await expect(voice).toHaveValue("");
  await voice.fill("樸實、安心，像在介紹自家麵包");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "已儲存" })).toBeVisible();
  await page.reload();
  await edit.click();
  await expect(voice).toHaveValue("樸實、安心，像在介紹自家麵包");
  await page.screenshot({ path: evidence("giveaway/brand-voice.png") });
});
