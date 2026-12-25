import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { aiDialog, breakAi, draftFailed, shootDialog } from "./ai-failure";
import { evidence } from "./evidence";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function fillBrief(page: Page, overrides: { endDate?: string } = {}) {
  await page.goto("/admin/campaigns/generate");
  await expect(page.getByText("模擬 AI：只驗證操作流程")).toBeVisible();
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("目標客群").selectOption({ label: "上班族咖啡愛好者" });
  await page.getByLabel("行銷目標").fill("推廣冬季新品");
  await page.getByLabel("任務模板").selectOption({ label: "品牌問卷" });
  await page.getByLabel("開始日").fill("2026-12-20");
  await page.getByLabel("結束日").fill(overrides.endDate ?? "2027-01-31");
  await page.getByLabel("預算（點）").fill("5000");
}

test("AI 產生的活動直接進入待審核，點鑽人員核准並發布後才會出現在會員端", async ({ page }) => {
  await fillBrief(page);
  await page.screenshot({ path: evidence("mvp-10/1-brief.png"), fullPage: true });
  await page.getByRole("button", { name: "產生草稿" }).click();
  await expect(page.getByLabel("活動名稱", { exact: true })).toHaveValue(/推廣冬季新品/);
  await expect(page.getByText("AI 草稿")).toBeVisible();
  await expect(page.getByLabel("獎勵點數", { exact: true })).toHaveValue("50");
  await expect(page.getByLabel("名額", { exact: true })).toHaveValue("100");
  await page.screenshot({ path: evidence("mvp-10/2-generated-draft.png"), fullPage: true });

  await expect(page.getByText("這是 AI 產生的活動，請審核內容，再核准並發布或退回。")).toBeVisible();
  await expect(page.getByRole("row", { name: /AI 送審/ })).toBeVisible();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await page.goto("/surveys");
  await expect(page.getByText(/推廣冬季新品/).first()).toBeVisible();
});

test("說明沒有勾選自動發布時，由點鑽人員審核", async ({ page }) => {
  await fillBrief(page);
  await expect(page.getByLabel(/通過審核規則後由系統自動核准並發布/)).not.toBeChecked();
  await expect(page.getByText("AI 產生的活動會進入待審核")).toBeVisible();
});

test("自動發布：勾選後，通過審核規則由系統發布，活動紀錄標明系統自動發布", async ({ page }) => {
  await fillBrief(page);
  await page.getByLabel(/通過審核規則後由系統自動核准並發布/).check();
  await page.getByRole("button", { name: "產生草稿" }).click();
  await expect(page.getByText("系統（自動發布）").first()).toBeVisible();
  await expect(page.getByText("未經人工核准")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-10/3-auto-published.png"), fullPage: true });
});

test("規則不符時提示修正，不會自動發布", async ({ page }) => {
  await fillBrief(page, { endDate: "2027-12-31" });
  await page.getByLabel(/通過審核規則後由系統自動核准並發布/).check();
  await page.getByRole("button", { name: "產生草稿" }).click();
  await expect(page.getByRole("region", { name: "狀態與審核" }).getByText("品牌問卷活動最長 90 天")).toBeVisible();
  // 停在待審核，可以修正或退回
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "退回", exact: true })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-10/4-needs-fix.png"), fullPage: true });
});

test("AI 失敗時保留輸入，可重試或手動建立活動", async ({ page }) => {
  await fillBrief(page);
  await breakAi(page, "**/api/admin/campaign-draft", draftFailed, "quota");
  await page.getByRole("button", { name: "產生草稿" }).click();
  await expect(aiDialog(page)).toContainText("原因：API 額度用完或請求太頻繁");
  await expect(aiDialog(page)).toContainText("到 AI Studio 檢查每日額度");
  await shootDialog(page, evidence("mvp-10/5-ai-failed.png"));
  await aiDialog(page).getByRole("button", { name: "知道了" }).click();
  await expect(page.getByRole("alert")).toContainText("你填寫的內容已保留");
  await expect(page.getByLabel("行銷目標")).toHaveValue("推廣冬季新品");
  await expect(page.getByLabel("預算（點）")).toHaveValue("5000");
  await expect(page.getByRole("link", { name: "手動建立活動" }).first()).toBeVisible();

  await page.unroute("**/api/admin/campaign-draft");
  await page.getByRole("button", { name: "重試" }).click();
  await expect(page.getByLabel("活動名稱", { exact: true })).toHaveValue(/推廣冬季新品/);
});
