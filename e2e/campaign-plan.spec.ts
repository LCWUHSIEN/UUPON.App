import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 從文件產生活動與活動月曆（ADR 0028）；AI 固定用模擬 AI */

test.beforeEach(() => {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
});

const plan = "雲豆咖啡 冬季問卷\n期間：2027/1/5～1/18\n預算 5,000 點，每人 50 點\n\n雲豆咖啡 平日下午消費活動\n獎勵 30 點";
const choose = (page: Page, name: string, content: string) =>
  page.locator("input[type=file]").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(content) });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("上傳企劃：拆成多個活動，明確的自動排程，不明確的在月曆改期後審核", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin");
  await page.getByRole("link", { name: "用 AI 產生活動" }).click();
  await expect(page.getByRole("button", { name: "產生活動" })).toBeDisabled();
  await choose(page, "一月企劃.txt", plan);
  await expect(page.getByText("一月企劃.txt")).toBeVisible();
  await page.getByLabel(/由系統自動核准並發布/).check();
  await page.screenshot({ path: evidence("campaign-plan/1-upload.png"), fullPage: true });
  await page.getByRole("button", { name: "產生活動" }).click();

  await expect(page.getByRole("heading", { name: "已建立 2 個活動" })).toBeVisible();
  await expect(page.getByText("1 個已自動核准，1 個等待審核。")).toBeVisible();
  const [clear, unclear] = [page.getByTestId("plan-item").nth(0), page.getByTestId("plan-item").nth(1)];
  await expect(clear.getByText("已排程", { exact: true })).toBeVisible();
  await expect(unclear.getByText("請確認開始日、結束日、預算：文件沒有明確寫出。")).toBeVisible();
  await clear.getByRole("button", { name: "查看每個欄位的依據" }).click();
  await expect(clear.getByText("「預算 5,000」")).toBeVisible();
  await page.screenshot({ path: evidence("campaign-plan/2-result.png"), fullPage: true });

  await page.getByRole("link", { name: "在月曆上查看" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "活動月曆" })).toBeVisible();
  for (let i = 0; i < 6 && !(await page.getByRole("heading", { name: "2027 年 1 月" }).isVisible()); i++) await page.getByRole("button", { name: "下個月" }).click();
  await expect(page.getByRole("button", { name: "雲豆咖啡品牌問卷・已排程" }).first()).toBeVisible();
  await page.screenshot({ path: evidence("campaign-plan/3-calendar.png"), fullPage: true });
  await page.getByRole("button", { name: "雲豆咖啡品牌問卷・已排程" }).first().click();
  await expect(page.getByRole("dialog").getByText("要先取消排程才能改期")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "雲豆咖啡離峰消費・待審核" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("開始日", { exact: true }).fill("2027-01-20");
  await dialog.getByLabel("結束日").fill("2027-01-10");
  await expect(dialog.getByRole("button", { name: "儲存日期" })).toBeDisabled();
  await dialog.getByLabel("結束日").fill("2027-01-29");
  // 等對話框的淡入動畫結束
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await page.screenshot({ path: evidence("campaign-plan/4-reschedule.png") });
  await dialog.getByRole("button", { name: "儲存日期" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "雲豆咖啡離峰消費・待審核" }).first().click();
  await expect(dialog.getByLabel("開始日", { exact: true })).toHaveValue("2027-01-20");
  await dialog.getByRole("link", { name: "查看並審核" }).click();
  await expect(page.getByRole("heading", { name: "AI 產生時的依據" })).toBeVisible();
  await expect(page.getByText("缺少預算").first()).toBeVisible();
});

test("可以只打字；格式不支援時說明做法並保留輸入", async ({ page }) => {
  await page.goto("/admin/campaigns/plan");
  await choose(page, "企劃.docx", "PK\u0003\u0004");
  await page.getByLabel(/補充說明/).fill("雲豆咖啡做問卷，1/5～1/18，預算 5000 點，每人 50 點");
  await page.getByRole("button", { name: "產生活動" }).click();
  await expect(page.getByRole("alert").getByText("請另存成 PDF 再上傳")).toBeVisible();
  await page.getByRole("button", { name: "移除企劃.docx" }).click();
  await page.getByRole("button", { name: "產生活動" }).click();
  await expect(page.getByRole("heading", { name: "已建立 1 個活動" })).toBeVisible();
});

test("直式手機的月曆改成清單；各寬度沒有左右捲動", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/admin/campaigns/plan", "/admin/campaigns/calendar"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow(page), `${path} ${width}`).toBeLessThanOrEqual(0);
    }
    if (width === 1440) await page.screenshot({ path: evidence("campaign-plan/6-calendar-all.png"), fullPage: true });
    if (width === 390) {
      await page.screenshot({ path: evidence("campaign-plan/5-calendar-portrait.png") });
      await page.getByRole("button", { name: /^查看/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  }
});
