import { execFileSync } from "node:child_process";
import Database from "better-sqlite3";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 管理端登入：沒有登入先到登入頁，角色由帳號決定（ADR 0035）。 */

const survey = "/admin/campaigns/campaign-cloudbean-survey";
function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const nav = (page: Page) => page.getByRole("navigation", { name: "點鑽管理端導覽" });
const loginHeading = (page: Page) => page.getByRole("heading", { name: "登入點鑽管理端", level: 1 });

async function submitLogin(page: Page, account: string, password = "000") {
  await expect(loginHeading(page)).toBeVisible();
  await page.getByLabel("帳號", { exact: true }).fill(account);
  await page.getByLabel("密碼", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登入", exact: true }).click();
}

async function openAccount(page: Page) {
  const toggle = page.getByRole("button", { name: /^帳號/ });
  if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  return page.getByRole("region", { name: "帳號" });
}

test("沒有登入時先到登入頁；密碼錯誤有說明，登入後回到原本要去的頁面", async ({ page }) => {
  for (const url of ["/admin", "/admin/operations", survey]) {
    await page.goto(url);
    await expect(loginHeading(page)).toBeVisible();
    await expect(page).toHaveURL("/admin/login");
  }
  await expect(page.getByRole("main")).not.toContainText(/ep01|mb01|000/);
  await page.screenshot({ path: evidence("admin-login/01-login.png") });
  await submitLogin(page, "mb01", "123");
  await expect(page.getByRole("alert")).toHaveText("帳號或密碼不正確");
  await page.screenshot({ path: evidence("admin-login/02-wrong-password.png") });
  await submitLogin(page, "mb01");
  await expect(page).toHaveURL(survey);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // 重新整理後仍是登入狀態；已登入時不再顯示登入頁
  await page.reload();
  await expect(page).toHaveURL(survey);
  await page.goto("/admin/login");
  await expect(page).toHaveURL("/admin");
});

test("ep01 送審後不能發布，登出換 mb01 核准並發布，紀錄寫明帳號與角色", async ({ page }) => {
  await page.goto(survey);
  await submitLogin(page, "ep01");
  const side = page.getByRole("region", { name: "狀態與審核" });
  await expect(side.getByRole("button", { name: "核准並發布" })).toHaveCount(0);
  await page.screenshot({ path: evidence("admin-login/03-editor.png") });
  await side.getByRole("button", { name: "送審" }).click();
  await expect(side.getByText("等待審核者或管理者核准並發布，或退回修改。")).toBeVisible();

  await (await openAccount(page)).getByRole("button", { name: "登出" }).click();
  await submitLogin(page, "mb01");
  await expect(page).toHaveURL("/admin");
  await page.goto(survey);
  await side.getByRole("button", { name: "核准並發布" }).click();
  await expect(side.getByText("會員看得到這個活動。")).toBeVisible();
  await expect(page.getByRole("row", { name: /ep01（編輯）/ })).toContainText("送審");
  await expect(page.getByRole("row", { name: /mb01（管理者）/ })).toContainText("核准並發布");
  await page.screenshot({ path: evidence("admin-login/04-published.png"), fullPage: true });
});

test("編輯看不到紀錄、系統問題與展示時間；管理者可以設定展示時間", async ({ page }) => {
  await page.goto("/admin/issues");
  await submitLogin(page, "ep02");
  await expect(page.getByRole("heading", { name: "編輯不能使用這個頁面。" })).toBeVisible();
  await expect(nav(page).getByRole("link", { name: "系統問題" })).toHaveCount(0);
  await expect(nav(page).getByRole("link", { name: "操作紀錄" })).toHaveCount(0);
  const account = await openAccount(page);
  await expect(account.getByText("ep02（編輯）").last()).toBeVisible();
  await expect(account.getByLabel("展示時間", { exact: true })).toHaveCount(0);
  await account.getByRole("button", { name: "登出" }).click();

  await submitLogin(page, "mb01");
  const time = (await openAccount(page)).getByLabel("展示時間", { exact: true });
  await expect(time).toHaveValue("2026-12-20T10:00");
  await page.screenshot({ path: evidence("admin-login/05-admin-controls.png") });
  await time.fill("2026-12-22T10:00");
  await page.getByRole("button", { name: "套用" }).click();
  await nav(page).getByRole("link", { name: "操作紀錄" }).click();
  await expect(page.getByRole("row", { name: /展示時間/ })).toContainText("mb01（管理者）");
});

test("使用途中登入失效，回到登入頁並說明原因，重新登入後回到同一頁", async ({ page }) => {
  await page.goto("/admin");
  await submitLogin(page, "mb01");
  await expect(page.getByRole("link", { name: "雲豆咖啡新品" })).toBeVisible();
  const db = new Database("data/e2e.db");
  db.exec("UPDATE admin_sessions SET expires_at = '2000-01-01T00:00:00'");
  db.close();
  await nav(page).getByRole("link", { name: "兌換紀錄" }).click();
  await expect(page.getByText("登入已失效，請重新登入。")).toBeVisible();
  await page.screenshot({ path: evidence("admin-login/06-expired.png") });
  // 重新整理後仍說明原因
  await page.reload();
  await expect(page.getByText("登入已失效，請重新登入。")).toBeVisible();
  await submitLogin(page, "mb01");
  await expect(page).toHaveURL("/admin/redemptions");
});

test("在另一個分頁換帳號後，回到原分頁會顯示新的帳號與權限", async ({ page, context }) => {
  await page.goto(survey);
  await submitLogin(page, "ep01");
  await expect(page.getByRole("button", { name: "送審" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/admin");
  await (await openAccount(other)).getByRole("button", { name: "登出" }).click();
  await submitLogin(other, "mb01");
  await expect(nav(other)).toBeVisible();

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: /^帳號/ })).toContainText("mb01（管理者）");
  await expect(page.getByRole("button", { name: "核准並發布" })).toBeVisible();
});

for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
  test(`${width}×${height}：登入頁不必捲動就看得到登入按鈕`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/admin/login");
    await expect(page.getByRole("button", { name: "登入", exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
