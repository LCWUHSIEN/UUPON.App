import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { fact } from "./facts";
import { evidence } from "./evidence";

const survey = "campaign-cloudbean-survey";
const purchase = "campaign-cloudbean-purchase";
const voucher = "雲豆咖啡燕麥拿鐵兌換券";

function resetDemoDatabase() {
  // The E2E server uses a dedicated database, and Playwright runs one worker.
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("問卷累點、兌換咖啡券、驗證模擬 POS 與核對管理端紀錄", async ({ page, request }) => {
  for (const id of [survey, purchase]) {
    for (const action of ["submit", "approve-and-publish"]) {
      expect((await request.post(`/api/admin/campaigns/${id}/actions`, {
        data: { actor: "點鑽人員（展示）", action },
      })).ok()).toBe(true);
    }
  }

  await page.goto("/");
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  await page.goto(`/tasks/${survey}`);
  await page.getByRole("group", { name: "你想試喝季節新品嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對季節新品有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByText("點數餘額 50 點")).toBeVisible();
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await page.getByRole("link", { name: "查看票券" }).click();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  const ticketPath = new URL(page.url()).pathname;

  await page.goto("/tasks");
  await page.getByRole("link", { name: "指定消費：雲豆咖啡門市消費" }).click();
  // 會員不必選交易。未達門檻的交易由伺服器拒絕，不發點也不影響後面的核銷
  const rejected = await request.post(`/api/member/tasks/${purchase}/purchase`, { data: { transactionId: "demo-pos-100" } });
  expect(rejected.status()).toBe(409);
  expect(await rejected.json()).toMatchObject({ violations: [{ code: "purchase-spend-insufficient" }] });
  await page.reload();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await expect(page.getByLabel("選擇交易")).toHaveCount(0);

  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await expect(page.getByRole("img", { name: "消費編號 demo-pos-180 的 QR code" })).toBeVisible();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  await page.screenshot({ path: evidence("purchase-redeem/1-qr.png"), fullPage: true });
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功，已取得 30 點" })).toBeVisible();
  await expect(page.getByRole("button", { name: /核銷/ })).toHaveCount(0);
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();
  await page.screenshot({ path: evidence("purchase-redeem/2-granted.png"), fullPage: true });
  await page.reload();
  await expect(fact(page, "資格")).toHaveText("已領取點數");
  await expect(page.getByRole("button", { name: /核銷/ })).toHaveCount(0);

  const repeated = await request.post(`/api/member/tasks/${purchase}/purchase`, {
    data: { transactionId: "demo-pos-180" },
  });
  expect(repeated.status()).toBe(409);
  expect(await repeated.json()).toMatchObject({ violations: [{ code: "already-claimed" }] });

  await page.getByRole("link", { name: "查看點數取得紀錄" }).click();
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /品牌問卷.*咖啡新品.*\+50 點/ })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: /拿鐵兌換券.*-40 點/ })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: /指定消費.*門市消費.*\+30 點/ })).toHaveCount(1);
  await page.screenshot({ path: evidence("mvp-11/3-member-points.png"), fullPage: true });

  const balanceResponse = await request.get("/api/member/points");
  const ledger = await balanceResponse.json();
  expect(ledger.balance).toBe(40);
  expect(ledger.transactions).toHaveLength(3);
  expect(ledger.transactions).toEqual(expect.arrayContaining([
    expect.objectContaining({ campaignId: survey, sourceKind: "task-grant", sourceId: expect.stringMatching(/^verification:/), delta: 50 }),
    expect.objectContaining({ campaignId: null, sourceKind: "redemption", sourceLabel: voucher, delta: -40 }),
    expect.objectContaining({ campaignId: purchase, sourceKind: "task-grant", sourceId: "pos-transaction:demo-pos-180", delta: 30 }),
  ]));

  await page.goto(ticketPath);
  await expect(page.getByRole("heading", { name: voucher })).toBeVisible();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-11/4-ticket-detail.png"), fullPage: true });

  await page.goto(`/admin/campaigns/${purchase}`);
  await expect(page.getByTestId("participation")).toContainText(/完成人數1/);
  await expect(fact(page, "未通過")).toHaveText("2 次");
  await page.getByRole("button", { name: /最近 10 筆模擬 POS 消費驗證與發點紀錄/ }).click();
  await expect(page.getByRole("row", { name: /未通過.*交易金額未達最低消費門檻/ })).toHaveCount(1);
  await expect(page.getByRole("row", { name: /未通過.*已領取點數/ })).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "通過", exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /demo-member.*\+30 點/ })).toHaveCount(1);
  const admin = await (await request.get(`/api/admin/campaigns/${purchase}/task-records`)).json();
  const posGrant = ledger.transactions.find((entry: { sourceId: string }) => entry.sourceId === "pos-transaction:demo-pos-180");
  expect(admin.grants).toEqual([expect.objectContaining({ id: posGrant.id, memberId: "demo-member", delta: 30 })]);
  expect(admin.verifications).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: admin.grants[0].verificationId, result: "passed" }),
    expect.objectContaining({ reason: "purchase-spend-insufficient", result: "rejected" }),
  ]));
  await page.screenshot({ path: evidence("mvp-11/5-admin-records.png"), fullPage: true });
});
