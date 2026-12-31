import { execFileSync } from "node:child_process";
import { expect, test } from "./test";

/* 介面元件換成 Astryx 後，仍要維持的操作行為（ADR 0009）。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("停用的按鈕：點擊、鍵盤與程式觸發都不會送出請求", async ({ page, request }) => {
  // 這個時間還沒有任何符合條件的消費，核銷按鈕停用
  expect((await request.put("/api/settings/display-time", { data: { displayTime: "2026-12-19T10:00" } })).ok()).toBe(true);
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST") posts.push(r.url()); });
  await page.goto("/tasks/campaign-haoshi-purchase");
  const submit = page.getByRole("button", { name: "核銷", exact: true });
  await expect(submit).toBeDisabled();
  await expect(page.getByText("還沒有符合條件的消費。到適用門市消費後，再回來核銷。")).toBeVisible();
  await submit.click({ force: true });
  await submit.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await submit.evaluate((el: HTMLButtonElement) => el.click());
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("篩選標籤：再按一次選中的標籤，仍維持選中", async ({ page }) => {
  await page.goto("/rewards");
  const coffee = page.getByRole("group", { name: "商品類別" }).getByRole("button", { name: "咖啡" });
  await coffee.click();
  await expect(coffee).toHaveAttribute("aria-pressed", "true");
  await coffee.click();
  await expect(coffee).toHaveAttribute("aria-pressed", "true");
});

test("整張可點的卡片：點說明文字只換頁一次，按一次返回就回到原頁", async ({ page }) => {
  await page.goto("/me");
  // 上方的點數、簽到、生日禮與票券載入後會把卡片往下推；force 不等版面穩定，要先等它們載入完，否則會點空
  await page.waitForLoadState("networkidle");
  await page.getByText("包含已使用與失效的").click({ force: true });
  await expect(page).toHaveURL(/\/tickets$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/me$/);
});
