import { execFileSync } from "node:child_process";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./test";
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
      data: { action },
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

const confirm = (page: Page) => page.getByRole("button", { name: "確認核銷" });
const unlocked = (page: Page) => page.getByText("商家加碼已解鎖（展示）", { exact: true });

test("按核銷展開 QR code 再確認，不必選門市；核銷後解鎖加碼，管理端看得到紀錄", async ({ page, request }) => {
  const ticketId = await earnAndRedeem(request);

  await page.goto(`/tickets/${ticketId}`);
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  await expect(page.getByText("核銷後可享商家加碼（展示）", { exact: true })).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await expect(page.getByRole("img", { name: `票券編號 ${ticketId} 的 QR code` })).toBeVisible();
  await expect(page.getByLabel("本門市")).toHaveCount(0);
  // 只展開 QR code 還沒有核銷
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  await expect(unlocked(page)).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-04/1-qr-code.png"), fullPage: true });

  await confirm(page).click();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功：雲豆咖啡 大安店" })).toBeVisible();
  await expect(page.getByText("已使用", { exact: true })).toBeVisible();
  await expect(unlocked(page)).toBeVisible();
  await expect(page.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-04/2-redeemed.png"), fullPage: true });

  await page.reload();
  await expect(page.getByText("已使用", { exact: true })).toBeVisible();
  await expect(unlocked(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "核銷", exact: true })).toHaveCount(0);
  await expect(page.getByText(/在 雲豆咖啡 大安店 核銷/)).toBeVisible();
  await page.screenshot({ path: evidence("mvp-04/3-ticket-used.png"), fullPage: true });

  await page.goto("/admin/redemptions");
  await expect(page.getByRole("row", { name: /燕麥拿鐵兌換券.*已使用.*雲豆咖啡 大安店/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-04/4-admin-record.png"), fullPage: true });
});

test("錯誤門市不能核銷；另一個畫面已經核銷過的票券，再確認會被拒絕，兩者都不解鎖加碼", async ({ page, request }) => {
  const ticketId = await earnAndRedeem(request);
  const use = (storeId: string) => request.post(`/api/store/tickets/${ticketId}/use`, { data: { storeId } });
  // 會員端不選門市，門市檢查由伺服器負責
  const wrong = await use("store-wheatfield-zhongshan");
  expect(wrong.status()).toBe(409);
  expect(JSON.stringify(await wrong.json())).toContain("不適用於本門市");
  expect(JSON.stringify(await wrong.json())).not.toContain("甜點");

  await page.goto(`/tickets/${ticketId}?redeem=1`);
  await expect(confirm(page)).toBeVisible();
  await expect(unlocked(page)).toHaveCount(0);
  expect((await use("store-cloudbean-xinyi")).status()).toBe(200);
  await confirm(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "此票券已使用" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功" })).toHaveCount(0);
  await expect(page.getByText(/在 雲豆咖啡 信義店 核銷/)).toBeVisible();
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

test("從商城卡片按兌換時，確認對話框也預告商家加碼；其他品項不顯示", async ({ page, request }) => {
  await request.post("/api/member/birthday-gift/claim"); // 小安領生日禮 50 點，點數足夠才能按兌換
  await page.goto("/rewards");
  const open = async (itemId: string) => {
    await page.getByTestId(`redemption-${itemId}`).getByRole("button", { name: "兌換", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "確認兌換" })).toBeVisible();
    return dialog;
  };
  const latte = await open("redemption-cloudbean-latte");
  await expect(latte.getByText("核銷後可享商家加碼（展示）", { exact: true })).toBeVisible();
  await expect(latte.getByText("同次消費加購甜點現折 NT$20", { exact: true })).toBeVisible();
  await expect(latte.getByText("商家加碼已解鎖（展示）", { exact: true })).toHaveCount(0);
  await latte.getByRole("button", { name: "取消" }).click();

  const notebook = await open("redemption-dailypick-notebook");
  await expect(notebook.getByText("核銷後可享商家加碼（展示）", { exact: true })).toHaveCount(0);
});
