import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const campaignPage = "/admin/campaigns/campaign-cloudbean-survey";

test("點鑽人員查看問卷摘要，逐項回查去識別化原文", async ({ page }) => {
  await page.goto(campaignPage);
  await expect(page.getByRole("heading", { name: "問卷摘要" })).toBeVisible();
  await expect(page.getByText("只驗證操作流程")).toBeVisible();
  await expect(page.getByText("口味與風味：")).toBeVisible();

  const point = page.getByText("價格與優惠：");
  await expect(point).toBeVisible();
  await page.getByRole("button", { name: /查看原文/ }).nth(1).click();
  await expect(page.getByRole("status").filter({ hasText: /^回覆 \d+：/ }).first()).toBeVisible();
  await page.screenshot({ path: evidence("mvp-09/1-summary-with-source.png"), fullPage: true });

  await expect(page.getByRole("heading", { name: "問卷原文（去識別化）" })).toBeVisible();
  await expect(page.getByText("價格如果太貴就不太會買，希望有優惠折扣。").first()).toBeVisible();
  await expect(page.getByText(/demo-member/).first()).toHaveCount(0);
});

test("會員在問卷填寫文字意見，之後出現在原文裡", async ({ page, request }) => {
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post("/api/admin/campaigns/campaign-cloudbean-survey/actions", {
      data: { actor: "點鑽人員（展示）", action },
    })).ok()).toBe(true);
  }
  await page.goto("/tasks/campaign-cloudbean-survey");
  await page.getByLabel("你想試喝季節新品嗎？").selectOption({ label: "我會想試試看" });
  await page.getByLabel(/你對雲豆咖啡的季節新品/).fill("拿鐵新品的堅果香氣很特別");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status")).toContainText("已取得 50 點");
  await page.goto(campaignPage);
  await expect(page.getByText("拿鐵新品的堅果香氣很特別").first()).toBeVisible();
});

test("摘要失敗時顯示提示，問卷原文仍可查看", async ({ page, request }) => {
  expect((await request.put("/api/settings/ai-failure", { data: { enabled: true } })).ok()).toBe(true);
  await page.goto(campaignPage);
  await expect(page.getByText("問卷摘要暫時無法提供，仍可查看問卷原文。")).toBeVisible();
  await expect(page.getByText("價格如果太貴就不太會買，希望有優惠折扣。")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-09/2-summary-failed-raw-visible.png"), fullPage: true });
});
