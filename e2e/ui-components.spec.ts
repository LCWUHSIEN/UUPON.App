import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

/* 介面元件換成 Astryx 後，仍要維持的操作行為（ADR 0009）。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("停用的按鈕：點擊、鍵盤與表單送出都不會送出請求", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST") posts.push(r.url()); });
  await page.goto("/tasks/campaign-haoshi-purchase");
  const submit = page.getByRole("button", { name: "驗證消費" });
  await expect(submit).toBeDisabled();
  await submit.click({ force: true });
  await submit.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  // 等同在欄位按 Enter 送出表單：瀏覽器會觸發送出按鈕的點擊
  await submit.evaluate((el: HTMLButtonElement) => el.click());
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("已發布的活動不能修改：整組欄位都停用", async ({ page }) => {
  await page.goto("/admin/campaigns/campaign-haoshi-purchase");
  await expect(page.getByText("此狀態或角色不能修改活動內容。")).toBeVisible();
  for (const name of ["活動名稱", "品牌", "任務模板", "活動文案", "開始日", "獎勵點數"]) {
    await expect(page.getByLabel(name, { exact: true })).toBeDisabled();
  }
  for (const box of await page.getByRole("main").getByRole("checkbox").all()) await expect(box).toBeDisabled();
});

test("篩選標籤：再按一次選中的標籤，仍維持選中", async ({ page }) => {
  await page.goto("/");
  const coffee = page.getByRole("group", { name: "品牌類別" }).getByRole("button", { name: "咖啡" });
  await coffee.click();
  await expect(coffee).toHaveAttribute("aria-pressed", "true");
  await coffee.click();
  await expect(coffee).toHaveAttribute("aria-pressed", "true");
});

test("整張可點的卡片：點說明文字只換頁一次，按一次返回就回到原頁", async ({ page }) => {
  await page.goto("/");
  await page.getByText("依類別找商家、門市與營業時間。").click({ force: true });
  await expect(page.getByRole("heading", { name: "品牌目錄", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "UUPON", level: 1 })).toBeVisible();
});
