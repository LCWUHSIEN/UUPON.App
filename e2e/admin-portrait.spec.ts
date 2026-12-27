import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

/* 點鑽管理端兼顧直式與寬式：直式時表格的每一列改成卡片，不必左右捲動；寬式維持表格。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const sizes = [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }];
const pages = ["/admin", "/admin/catalog", "/admin/redemptions", "/admin/operations", "/admin/issues"];

test("各頁表格在直式與寬式都不必左右捲動", async ({ page, request }) => {
  const redeemed = await request.post("/api/member/redemptions", {
    headers: { "x-member": "demo-friend" },
    data: { itemId: "redemption-cloudbean-latte", expectedPoints: 40, requestId: crypto.randomUUID() },
  });
  expect(redeemed.ok()).toBe(true);
  const { campaigns } = await (await request.get("/api/admin/campaigns")).json();
  const surveyed = campaigns.find((c: { responseCount: number | null }) => c.responseCount).id;
  for (const path of [...pages, `/admin/campaigns/${surveyed}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    for (const size of sizes) {
      await page.setViewportSize(size);
      const hidden = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth,
        ...[...document.querySelectorAll("table")].map((t) => t.scrollWidth - t.parentElement!.clientWidth)));
      await expect.poll(hidden, { message: `${path} ${size.width}` }).toBeLessThanOrEqual(1);
    }
  }
  await page.goto("/admin/redemptions");
  await expect(page.getByRole("cell", { name: "demo-friend" })).toBeVisible();
  await page.screenshot({ path: evidence("admin-portrait/5-redemptions-wide.png") });
  await page.setViewportSize(sizes[0]);
  await page.screenshot({ path: evidence("admin-portrait/6-redemptions-phone.png") });
});

test("直式的活動卡片看得到全部欄位，仍可依列與欄位名稱找到內容", async ({ page }) => {
  await page.setViewportSize(sizes[0]);
  await page.goto("/admin");
  const row = page.getByRole("row", { name: /雲豆咖啡秋季飲品回饋/ });
  await row.scrollIntoViewIfNeeded();
  await expect(row.getByRole("cell", { name: "列表置頂" })).toBeInViewport();
  await expect(row.getByRole("link", { name: /查看摘要/ })).toBeInViewport();
  await expect(page.getByRole("columnheader", { name: "活動期間" })).toHaveCount(1);
  await page.screenshot({ path: evidence("admin-portrait/1-campaigns-phone.png") });
  await page.setViewportSize(sizes[1]);
  await page.screenshot({ path: evidence("admin-portrait/2-campaigns-tablet.png") });
  await page.setViewportSize(sizes[0]);
  await page.goto("/admin/catalog");
  await expect(page.getByRole("button", { name: "編輯 好食堂" })).toBeVisible();
  await page.screenshot({ path: evidence("admin-portrait/3-catalog-phone.png") });
  await page.goto("/admin/operations");
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await page.screenshot({ path: evidence("admin-portrait/4-operations-phone.png") });
});
