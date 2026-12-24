import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

/* 操作紀錄與系統問題：誰改了什麼、AI 為什麼失敗，都查得到。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("修改品牌後，操作紀錄列出操作者與修改前後的內容，可以依動作篩選", async ({ page }) => {
  await page.goto("/admin/catalog");
  await page.getByLabel("操作者", { exact: true }).fill("阿明");
  await page.getByRole("button", { name: "編輯 好食堂" }).click();
  await page.getByLabel("品牌名稱").fill("好食堂二館");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByText("已儲存")).toBeVisible();

  await page.getByRole("link", { name: "操作紀錄" }).click();
  const row = page.getByRole("row", { name: /好食堂二館/ });
  await expect(row).toContainText("阿明");
  await expect(row).toContainText("修改：名稱（「好食堂」→「好食堂二館」）");
  await page.screenshot({ path: evidence("admin-logs/01-operations.png"), fullPage: true });

  await page.getByRole("button", { name: "移除", exact: true }).click();
  await expect(page.getByRole("heading", { name: "沒有符合的操作紀錄。" })).toBeVisible();
  await page.getByRole("button", { name: "看全部紀錄" }).click();
  await expect(row).toBeVisible();
});

test("模擬 AI 失敗：畫面說明是展示用，摘要寫出原因，系統問題留下紀錄", async ({ page }) => {
  await page.goto("/admin");
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/settings/ai-failure") && r.ok()),
    page.getByLabel("模擬 AI 失敗", { exact: true }).check(),
  ]);
  await expect(page.getByText("不是真的故障。要恢復請在上方的展示控制關閉。")).toBeVisible();

  await page.goto("/admin/campaigns/campaign-cloudbean-autumn-survey");
  await expect(page.getByTestId("survey-summary")).toContainText("原因：已開啟「模擬 AI 失敗」");
  await page.getByTestId("survey-summary").screenshot({ path: evidence("admin-logs/02-summary-reason.png") });

  await page.getByRole("link", { name: "系統問題" }).click();
  const row = page.getByRole("row", { name: /問卷摘要/ }).first();
  await expect(row).toContainText("展示");
  await expect(row).toContainText("在展示控制關閉「模擬 AI 失敗」。");
  await page.screenshot({ path: evidence("admin-logs/03-issues.png"), fullPage: true });
});
