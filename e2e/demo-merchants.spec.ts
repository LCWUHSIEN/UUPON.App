import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

/* 示範商家（飲料、餐飲、生活零售）：會員一進首頁就有活動，可以累點再兌換這些品牌的票券。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("首頁有其他品牌的精選活動；完成問卷與指定消費累點，再兌換手搖飲券", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("campaign-campaign-sunnytea-survey").getByText("晴茶飲冬季新口味")).toBeVisible();
  await expect(page.getByTestId("campaign-campaign-dailypick-survey").getByText("日日選物環保習慣")).toBeVisible();
  await page.screenshot({ path: evidence("demo-merchants/1-home.png"), fullPage: true });

  await page.goto("/tasks/campaign-sunnytea-survey");
  await page.getByRole("group", { name: "你想喝到冬季限定的桂圓紅棗茶嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對甜度、溫度或配料有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();

  await page.goto("/tasks/campaign-haoshi-purchase");
  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 40 點" })).toBeVisible();
  await page.screenshot({ path: evidence("demo-merchants/2-purchase-points.png"), fullPage: true });

  await page.getByRole("link", { name: "商城", exact: true }).click();
  await page.getByRole("link", { name: "晴茶飲珍珠奶茶兌換券" }).click();
  await expect(page.getByText("點數餘額 70 點")).toBeVisible();
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();

  await page.getByRole("link", { name: "個人", exact: true }).click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await expect(page.getByRole("link", { name: "晴茶飲珍珠奶茶兌換券" })).toHaveCount(1);
  await page.screenshot({ path: evidence("demo-merchants/3-tickets.png"), fullPage: true });
});
