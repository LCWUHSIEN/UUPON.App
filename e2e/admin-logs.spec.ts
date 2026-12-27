import { execFileSync } from "node:child_process";
import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";
import { setOperator } from "./admin";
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
  await setOperator(page, "阿明");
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

  // 依操作者與日期篩選；日期順序相反時說明，不套用
  const filters = page.getByRole("main");
  await filters.getByLabel("操作者", { exact: true }).selectOption({ label: "阿明（管理者）" });
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(row).toBeVisible();
  await filters.getByLabel("到", { exact: true }).fill("2000-01-01");
  await expect(page.getByRole("heading", { name: "沒有符合的操作紀錄。" })).toBeVisible();
  await filters.getByLabel("從", { exact: true }).fill("2000-01-02");
  await expect(page.getByText("開始日期不能晚於結束日期")).toBeVisible();
  await expect(row).toBeVisible();
  await filters.getByLabel("操作者", { exact: true }).selectOption({ label: "系統" });
  await expect(page.getByRole("cell", { name: "系統示範資料" }).first()).toBeVisible();
  await expect(page.getByText("seed")).toHaveCount(0);
});

test("系統問題列出 AI 失敗的原因、建議處理與詳細內容", async ({ page }) => {
  const db = new Database("data/e2e.db");
  const insert = db.prepare("INSERT INTO system_issues (at, source, reason, provider, detail) VALUES (?, ?, ?, ?, ?)");
  insert.run("2026-12-24T10:00:00", "survey-summary", "quota", "gemini:test-model", "ApiError: RESOURCE_EXHAUSTED");
  // 舊版留下、已移除的原因也要能顯示
  insert.run("2026-12-23T10:00:00", "campaign-draft", "simulated", "mock", "舊紀錄");
  db.close();
  await page.goto("/admin/issues");
  const row = page.getByRole("row", { name: /問卷摘要/ });
  for (const text of ["API 額度用完或請求太頻繁", "到 AI Studio 檢查每日額度", "gemini:test-model", "RESOURCE_EXHAUSTED"]) {
    await expect(row).toContainText(text);
  }
  await expect(page.getByRole("row", { name: /舊紀錄/ })).toContainText("原因不明的 AI 錯誤");
  await page.screenshot({ path: evidence("admin-logs/02-issues.png"), fullPage: true });
});
