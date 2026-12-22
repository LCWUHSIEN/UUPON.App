import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";
import { fact } from "./facts";

const autumn = "campaign-cloudbean-autumn-survey";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用；重建時也會關閉「模擬 AI 失敗」。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("點鑽人員查看已結束問卷的摘要，並從重點開啟相關原文", async ({ page }) => {
  await page.goto(`/admin/campaigns/${autumn}`);
  const summary = page.getByTestId("survey-summary");
  await expect(summary.getByRole("heading", { name: "問卷摘要" })).toBeVisible();
  await expect(summary).toContainText("目前為模擬 AI（關鍵字對照），只驗證操作流程");
  await expect(summary).toContainText("共 18 則去識別化回覆");
  await expect(summary.getByRole("row", { name: "我會想試試看 10" })).toBeVisible();

  const sweetness = summary.locator("[data-testid^=summary-point-]", { hasText: "甜度偏高" });
  await sweetness.getByRole("button", { name: "查看原文（3 則）" }).click();
  await expect(sweetness).toContainText("楓糖拿鐵太甜了，希望可以選半糖。");
  await expect(sweetness).toContainText("糖漿可以少一點");
  await expect(sweetness).not.toContainText("甜度剛好");
  await page.screenshot({ path: evidence("mvp-09/1-summary-with-originals.png"), fullPage: true });

  const originals = page.getByTestId("survey-responses");
  await expect(originals.getByTestId(/^survey-response-/)).toHaveCount(18);
  await expect(originals).toContainText("有新品可以打 [已遮蔽] 通知我。");
  await expect(originals).not.toContainText("0912");
  await expect(originals).not.toContainText("demo-survey-member");
});

test("摘要失敗時提示，點鑽人員仍能查看全部問卷原文", async ({ page, request }) => {
  expect((await request.put("/api/settings/ai-failure", { data: { enabled: true } })).ok()).toBe(true);
  await page.goto(`/admin/campaigns/${autumn}`);
  await expect(page.getByTestId("survey-summary")).toContainText("摘要暫時無法產生，請直接查看下方的問卷原文。");
  await expect(page.getByTestId("survey-summary").locator("[data-testid^=summary-point-]")).toHaveCount(0);
  await expect(page.getByTestId("survey-responses").getByTestId(/^survey-response-/)).toHaveCount(18);
  await expect(page.getByTestId("survey-responses")).toContainText("楓糖拿鐵太甜了，希望可以選半糖。");
  await page.screenshot({ path: evidence("mvp-09/2-summary-failed-originals.png"), fullPage: true });
});

test("會員填寫開放式題目，點鑽人員在同一活動看到去識別化的原文", async ({ page, request }) => {
  const created = await request.post("/api/admin/campaigns", { data: { actor: "E2E", draft: {
    name: "雲豆咖啡冬季新品意見", brandId: "brand-cloudbean", storeIds: ["store-cloudbean-xinyi"], templateId: "survey",
    templateFields: { questions: ["你想試喝冬季新品嗎？"], openQuestions: ["你對冬季新品有什麼建議？"] },
    copy: "留下建議送 30 點", startDate: "2026-12-20", endDate: "2027-01-15",
    reward: 30, quota: 50, budget: 1500, placement: "task-center-top",
  } } });
  expect(created.status()).toBe(201);
  const id = (await created.json()).campaign.id as string;
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action } })).ok()).toBe(true);
  }

  await page.goto(`/tasks/${id}`);
  await expect(fact(page, "完成條件")).toContainText("請勿填寫姓名、電話、Email 等個人資料");
  await page.getByLabel("你想試喝冬季新品嗎？").selectOption({ label: "我會想試試看" });
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("alert")).toContainText("開放式題目請填寫 1–200 字");
  await page.getByLabel("你對冬季新品有什麼建議？").fill("希望有無糖的熱可可，聯絡我 0987654321");
  await page.screenshot({ path: evidence("mvp-09/3-member-open-question.png"), fullPage: true });
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();

  await page.goto(`/admin/campaigns/${id}`);
  const response = page.getByTestId("survey-response-1");
  await expect(response).toContainText("希望有無糖的熱可可，聯絡我 [已遮蔽]");
  await expect(page.getByTestId("survey-responses")).not.toContainText("demo-member");
});
