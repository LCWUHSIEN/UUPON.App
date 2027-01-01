import { execFileSync } from "node:child_process";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./test";
import { evidence } from "./evidence";

const voucher = "雲豆咖啡燕麥拿鐵兌換券";

function resetDemoDatabase() {
  // The project runs with one worker and uses this database only for E2E.
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function earnSurveyPoints(page: Page, request: APIRequestContext) {
  const id = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, {
      data: { action },
    })).ok()).toBe(true);
  }
  await page.goto(`/tasks/${id}`);
  await page.getByRole("group", { name: "你想試喝季節新品嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對季節新品有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();
}

test("從 50 點問卷到兌換咖啡券、扣除紀錄與品牌門市", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "熱門兌點商品" })).toBeVisible();
  await page.getByRole("link", { name: "商城", exact: true }).click();
  await expect(page.getByRole("link", { name: "雲豆咖啡季節單品豆" })).toBeVisible();
  await expect(page.getByTestId("redemption-redemption-cloudbean-beans").getByText("60 點", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: voucher }).click();
  // 點數不夠時主按鈕寫出還差幾點、帶會員去賺點數，不能兌換；伺服器端的「點數不足」檢查由 API 測試涵蓋
  await expect(page.getByRole("link", { name: "還差 40 點，去賺點數" })).toHaveAttribute("href", "/surveys");
  await expect(page.getByRole("button", { name: "確認兌換" })).toHaveCount(0);
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-03/1-insufficient-points.png"), fullPage: true });

  await earnSurveyPoints(page, request);
  await page.goto("/");
  await expect(page.getByText("點數餘額 50 點")).toBeVisible();
  await page.getByRole("link", { name: voucher }).click();
  await expect(page.getByRole("link", { name: "雲豆咖啡 大安店" })).toHaveAttribute("href", "/stores/store-cloudbean-daan");
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await page.getByRole("link", { name: "查看票券" }).click();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  const ticketId = new URL(page.url()).pathname.split("/").at(-1);
  expect(ticketId).toMatch(/^[\da-f-]{36}$/);
  await expect(page.getByText(`票券編號 ${ticketId}`, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page).toHaveURL(/\/stores\/store-cloudbean-xinyi$/);
  await page.goBack();
  await page.getByRole("link", { name: "雲豆咖啡", exact: true }).click();
  await expect(page).toHaveURL(/\/brands\/brand-cloudbean$/);
  await page.goBack();
  await page.screenshot({ path: evidence("mvp-03/2-ticket-detail.png"), fullPage: true });

  await page.getByRole("link", { name: "個人", exact: true }).click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await expect(page.getByRole("link", { name: voucher })).toHaveCount(1);
  await page.goto("/points");
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /燕麥拿鐵兌換券.*-40 點/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-03/3-points-record.png"), fullPage: true });
  await page.goto("/admin/redemptions");
  await expect(page.getByRole("columnheader", { name: "票券編號" })).toBeVisible();
  const redemptionRow = page.getByRole("row", { name: /demo-member.*雲豆咖啡.*燕麥拿鐵兌換券.*40.*未使用/ });
  await expect(redemptionRow).toBeVisible();
  await expect(redemptionRow.getByRole("cell", { name: ticketId, exact: true })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-03/4-admin-redemptions.png"), fullPage: true });
});

test("已提交但遺失回應時，重新整理可用同一請求安全重試", async ({ page, request }) => {
  await earnSurveyPoints(page, request);
  await page.goto("/rewards/redemption-cloudbean-latte");
  const attempts: unknown[] = [];
  await page.route("**/api/member/redemptions", async (route) => {
    attempts.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (attempts.length === 1) {
      expect(response.status()).toBe(201);
      await route.abort();
    } else {
      expect(response.status()).toBe(200);
      await route.fulfill({ response });
    }
  });
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("alert")).toContainText("尚未確認兌換結果");
  await page.reload();
  await page.getByRole("button", { name: "重試原兌換請求" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  await page.getByRole("link", { name: "個人", exact: true }).click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await expect(page.getByRole("link", { name: voucher })).toHaveCount(1);
});
