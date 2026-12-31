import { execFileSync } from "node:child_process";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./test";
import { evidence } from "./evidence";

const latte = "redemption-cloudbean-latte";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

/** 用 #2 的問卷取得 50 點，再兌換 40 點的燕麥拿鐵券 */
async function earnAndRedeem(request: APIRequestContext) {
  const campaign = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${campaign}/actions`, { data: { action } })).ok()).toBe(true);
  }
  const task = await (await request.get(`/api/member/tasks/${campaign}`)).json();
  const answers = task.questions.map((q: { index: number; kind: string }) =>
    q.kind === "text" ? { questionIndex: q.index, text: "希望口味淡一點" } : { questionIndex: q.index, optionId: "interested" });
  expect((await request.post(`/api/member/tasks/${campaign}/survey`, { data: { answers } })).status()).toBe(201);
  expect((await request.post("/api/member/redemptions", {
    data: { itemId: latte, requestId: "00000000-0000-4000-8000-0000000000e5", expectedPoints: 40 },
  })).status()).toBe(201);
}

test("關鍵字搜尋：兌券前需先兌券，兌券後現在可用，週一大安店打烊", async ({ page, request }) => {
  // 折抵搜尋已退出導覽（ADR 0010），直接開網址
  await page.goto("/search");
  await page.getByRole("button", { name: "關鍵字", exact: true }).click();
  await page.getByRole("textbox", { name: "關鍵字", exact: true }).fill("拿鐵");
  await page.getByLabel("測試位置", { exact: true }).selectOption({ label: "信義區（松仁路附近）" });
  await page.getByLabel("搜尋範圍", { exact: true }).selectOption({ label: "3 公里內" });
  await page.getByRole("button", { name: "搜尋", exact: true }).click();

  const xinyi = page.getByTestId(`result-${latte}-store-cloudbean-xinyi`);
  const daan = page.getByTestId(`result-${latte}-store-cloudbean-daan`);
  await expect(xinyi).toContainText("需先兌券");
  await expect(xinyi).toContainText("還差 40 點");
  await expect(daan).toContainText("需先兌券");
  await page.screenshot({ path: evidence("mvp-05/1-needs-ticket.png"), fullPage: true });

  await earnAndRedeem(request);
  await page.reload();
  await expect(xinyi).toContainText("現在可用");
  await expect(daan).toContainText("現在可用");
  await page.screenshot({ path: evidence("mvp-05/2-now-available.png"), fullPage: true });

  await xinyi.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
  await expect(page.getByText("台北市信義區松仁路 100 號")).toBeVisible();
  await page.goBack();
  await xinyi.getByRole("link", { name: "雲豆咖啡", exact: true }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡", exact: true })).toBeVisible();
  await page.goBack();
  await xinyi.getByRole("link", { name: "查看票券" }).click();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();

  expect((await request.put("/api/settings/display-time", { data: { displayTime: "2026-12-21T12:00" } })).ok()).toBe(true);
  await page.goto("/search?q=拿鐵&location=xinyi&radius=3");
  await expect(xinyi).toContainText("現在可用");
  await expect(daan).toContainText("門市打烊中");
  await page.screenshot({ path: evidence("mvp-05/3-store-closed.png"), fullPage: true });
});

test("沒有符合條件的結果時顯示明確提示", async ({ page }) => {
  await page.goto("/search?mode=keyword");
  await page.getByRole("textbox", { name: "關鍵字", exact: true }).fill("壽司");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "找不到符合條件的折抵優惠" })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-05/4-no-results.png"), fullPage: true });
});
