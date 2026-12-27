import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { demoAnswers } from "./facts";
import { evidence } from "./evidence";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function earnAndRedeem(request: APIRequestContext) {
  const id = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, {
      data: { actor: "點鑽人員（展示）", action },
    })).ok()).toBe(true);
  }
  expect((await request.post(`/api/member/tasks/${id}/survey`, {
    data: { answers: demoAnswers },
  })).ok()).toBe(true);
  const redeemed = await request.post("/api/member/redemptions", {
    data: { itemId: "redemption-cloudbean-latte", requestId: crypto.randomUUID(), expectedPoints: 40 },
  });
  expect(redeemed.status()).toBe(201);
  return (await redeemed.json()).ticketId as string;
}

test("票券在適用門市核銷一次，之後無法重複核銷，會員與管理端都看到已使用", async ({ page, request }) => {
  const ticketId = await earnAndRedeem(request);

  await page.goto(`/tickets/${ticketId}`);
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  await expect(page.getByText("核銷後可享商家加碼（展示）", { exact: true })).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "前往門市核銷（展示）" }).click();
  await expect(page.getByLabel("票券編號")).toHaveValue(ticketId);

  await page.getByLabel("本門市").selectOption({ label: "麥穗烘焙所 中山店" });
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("alert")).toContainText("不適用於本門市");
  await expect(page.getByText("商家加碼已解鎖（展示）", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-04/1-store-not-applicable.png"), fullPage: true });

  await page.getByLabel("本門市").selectOption({ label: "雲豆咖啡 大安店" });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功" })).toBeVisible();
  await expect(page.getByText("商家加碼已解鎖（展示）", { exact: true })).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-04/2-redeemed.png"), fullPage: true });

  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("alert")).toContainText("已使用");
  await expect(page.getByText("商家加碼已解鎖（展示）", { exact: true })).toHaveCount(0);

  await page.goto(`/tickets/${ticketId}`);
  await expect(page.getByText("已使用", { exact: true })).toBeVisible();
  await expect(page.getByText("商家加碼已解鎖（展示）", { exact: true })).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await expect(page.getByText(/在 雲豆咖啡 大安店 核銷/)).toBeVisible();
  await page.screenshot({ path: evidence("mvp-04/3-ticket-used.png"), fullPage: true });

  await page.goto("/admin/redemptions");
  const row = page.getByRole("row", { name: /燕麥拿鐵兌換券.*已使用.*雲豆咖啡 大安店/ });
  await expect(row).toBeVisible();
  await page.screenshot({ path: evidence("mvp-04/4-admin-record.png"), fullPage: true });
});

test("指定的商家加碼在兌換前只預告，其他品項不顯示", async ({ page }) => {
  await page.goto("/rewards/redemption-cloudbean-latte");
  await expect(page.getByText("核銷後可享商家加碼（展示）", { exact: true })).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await expect(page.getByText("商家加碼已解鎖（展示）", { exact: true })).toHaveCount(0);
  await page.goto("/rewards/redemption-cloudbean-beans");
  await expect(page.getByRole("heading", { name: "雲豆咖啡季節單品豆", exact: true })).toBeVisible();
  await expect(page.getByText("核銷後可享商家加碼（展示）", { exact: true })).toHaveCount(0);
});
