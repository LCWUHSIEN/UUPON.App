import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 展示用角色切換：編輯送審、審核者發布、工程人員排查（ADR 0017）。 */

const survey = "/admin/campaigns/campaign-cloudbean-survey";
function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const switchTo = (page: Page, role: string) => page.getByLabel("角色", { exact: true }).selectOption({ label: role });
const nav = (page: Page) => page.getByRole("navigation", { name: "點鑽管理端導覽" });

test("編輯送審後不能發布，切換成審核者才能核准並發布", async ({ page }) => {
  await page.goto(survey);
  await switchTo(page, "編輯");
  const side = page.getByRole("region", { name: "狀態與審核" });
  await expect(side.getByRole("button", { name: "核准並發布" })).toHaveCount(0);
  await page.screenshot({ path: evidence("admin-roles/01-editor.png") });
  await side.getByRole("button", { name: "送審" }).click();
  await expect(side.getByText("等待審核者或管理者核准並發布，或退回修改。")).toBeVisible();

  await switchTo(page, "審核者");
  await expect(page.getByText("審核者只能查看活動內容，不能修改。")).toBeVisible();
  await page.screenshot({ path: evidence("admin-roles/02-reviewer.png") });
  await side.getByRole("button", { name: "核准並發布" }).click();
  await expect(side.getByText("會員看得到這個活動。")).toBeVisible();
  await expect(page.getByRole("row", { name: /小美（審核者）/ })).toContainText("核准並發布");
});

test("審核者看得到已儲存的內容，不受未儲存的修改影響", async ({ page }) => {
  await page.goto(survey);
  await page.getByRole("button", { name: "核准並發布" }).waitFor();
  await switchTo(page, "編輯");
  await page.getByRole("button", { name: "送審" }).click();
  await page.getByLabel("活動名稱").fill("還沒儲存的名稱");
  await switchTo(page, "審核者");
  await expect(page.getByText("還沒儲存的名稱")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "核准並發布" })).toBeEnabled();
});

test("各角色只看得到自己的選單、按鈕與展示設定；重新整理後角色不變", async ({ page }) => {
  await page.goto("/admin/issues");
  await switchTo(page, "編輯");
  await expect(page.getByRole("heading", { name: "編輯不能使用這個頁面。" })).toBeVisible();
  await expect(nav(page).getByRole("link", { name: "系統問題" })).toHaveCount(0);
  await expect(nav(page).getByRole("link", { name: "操作紀錄" })).toHaveCount(0);
  await expect(page.getByLabel("展示時間", { exact: true })).toHaveCount(0);
  await nav(page).getByRole("link", { name: "活動", exact: true }).click();
  await expect(page.getByRole("link", { name: "新增活動" })).toBeVisible();

  await switchTo(page, "工程人員");
  await page.reload();
  await expect(page.getByLabel("角色", { exact: true })).toHaveValue("engineer");
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await expect(page.getByRole("link", { name: "新增活動" })).toHaveCount(0);
  await nav(page).getByRole("link", { name: "品牌與門市" }).click();
  await expect(page.getByRole("heading", { name: "品牌與門市", level: 1 })).toBeVisible();
  await expect(page.getByRole("row", { name: /好食堂/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(新增|編輯)/ })).toHaveCount(0);
  await nav(page).getByRole("link", { name: "系統問題" }).click();
  await expect(page.getByRole("heading", { name: "系統問題", level: 1 })).toBeVisible();
  await page.screenshot({ path: evidence("admin-roles/03-engineer.png") });
});
