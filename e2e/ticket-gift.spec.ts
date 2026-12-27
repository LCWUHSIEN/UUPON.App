import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidence } from "./evidence";
import { demoAnswers } from "./facts";

/* 好友贈券：贈送、領取、收回。首版沒有登入，用示範會員切換扮演兩個人（ADR 0018）。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function newTicket(request: APIRequestContext) {
  expect((await request.post("/api/member/tasks/campaign-dailypick-survey/survey", { data: { answers: demoAnswers } })).ok()).toBe(true);
  const redeemed = await request.post("/api/member/redemptions", {
    data: { itemId: "redemption-cloudbean-latte", requestId: crypto.randomUUID(), expectedPoints: 40 },
  });
  return (await redeemed.json()).ticketId as string;
}
const giftCard = (page: Page) => page.getByTestId("ticket-gift");
const linkOf = async (page: Page) => (await giftCard(page).locator("code").textContent())!;
async function give(page: Page, message = "") {
  await page.getByRole("button", { name: "送給好友" }).click();
  const dialog = page.getByRole("dialog", { name: "送給好友" });
  await dialog.getByLabel("祝福（選填）").fill(message);
  await expect(dialog).toHaveCSS("opacity", "1");
  return dialog;
}

test("贈送票券、好友領取並核銷，贈送者看到已送出，管理端留下紀錄", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = await newTicket(request);
  await page.goto(`/tickets/${id}`);
  const dialog = await give(page, "辛苦了，請你喝咖啡！");
  await page.screenshot({ path: evidence("ticket-gift/1-give.png") });
  await dialog.getByRole("button", { name: "產生贈送連結" }).click();
  await expect(giftCard(page)).toContainText("連結有效至 2026-12-23 10:00");
  await expect(page.getByText("贈送中", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "核銷", exact: true })).toHaveCount(0);
  await page.screenshot({ path: evidence("ticket-gift/2-waiting.png"), fullPage: true });

  // 自己打開連結不能領取，切換成好友才可以
  await page.goto(await linkOf(page));
  await expect(page.getByText("這是你送出的票券，不能自己領取。")).toBeVisible();
  await page.getByLabel("示範會員").selectOption({ label: "小樂" });
  await expect(page.getByRole("heading", { name: "小安送你一張票券" })).toBeVisible();
  await expect(page.getByText("「辛苦了，請你喝咖啡！」")).toBeVisible();
  await page.getByRole("button", { name: "領取票券" }).waitFor();
  await page.screenshot({ path: evidence("ticket-gift/3-claim.png"), fullPage: true });
  await page.getByRole("button", { name: "領取票券" }).click();

  await expect(page).toHaveURL(new RegExp(`/tickets/${id}$`));
  await expect(page.getByText("小安送的票券：「辛苦了，請你喝咖啡！」")).toBeVisible();
  await expect(page.getByText("好友送的票券不能再轉送。")).toBeVisible();
  await expect(page.getByRole("button", { name: "送給好友" })).toHaveCount(0);
  await page.screenshot({ path: evidence("ticket-gift/4-received.png"), fullPage: true });

  await page.getByRole("button", { name: "核銷", exact: true }).click();
  // 領取後換了新的票券編號，QR code 也跟著換
  await expect(page.getByRole("img", { name: /的 QR code$/ })).not.toHaveAccessibleName(new RegExp(id));
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByText(/核銷成功/)).toBeVisible();

  await page.getByLabel("示範會員").selectOption({ label: "小安" });
  await page.goto("/tickets");
  await expect(page.getByRole("heading", { name: "已送出的票券" })).toBeVisible();
  await expect(page.getByText(/小樂已在 .* 領取/)).toBeVisible();
  await expect(page.getByTestId(`ticket-${id}`)).toHaveCount(0);
  await page.screenshot({ path: evidence("ticket-gift/5-sent.png"), fullPage: true });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/admin/redemptions");
  await expect(page.getByRole("row", { name: /demo-member.*已使用.*由 demo-friend 領取/ })).toBeVisible();
  await page.screenshot({ path: evidence("ticket-gift/6-admin.png"), fullPage: true });
});

test("領取前可以複製與收回連結；收回後好友看到說明，票券恢復可用", async ({ page, request, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const id = await newTicket(request);
  await page.goto(`/tickets/${id}`);
  await (await give(page)).getByRole("button", { name: "產生贈送連結" }).click();
  await giftCard(page).getByRole("button", { name: "複製連結" }).click();
  await expect(page.getByText("已複製連結。")).toBeVisible();
  const link = await linkOf(page);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.goto("/tickets");
  await expect(page.getByRole("heading", { name: "贈送中的票券" })).toBeVisible();
  await page.goto(`/tickets/${id}`);
  await giftCard(page).getByRole("button", { name: "收回" }).click();
  await expect(page.getByRole("button", { name: "核銷", exact: true })).toBeVisible();

  await page.goto(link);
  await page.getByLabel("示範會員").selectOption({ label: "小樂" });
  await expect(page.getByText("贈送者已收回這張票券。")).toBeVisible();
  await expect(page.getByRole("button", { name: "領取票券" })).toHaveCount(0);
});

test("各寬度的票券頁與領取頁都沒有左右捲動", async ({ page, request }) => {
  const id = await newTicket(request);
  await page.goto(`/tickets/${id}`);
  await (await give(page, "祝".repeat(100))).getByRole("button", { name: "產生贈送連結" }).click();
  const link = await linkOf(page);
  for (const url of [`/tickets/${id}`, link]) {
    await page.goto(url);
    await expect(page.getByText("祝".repeat(100))).toBeVisible();
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${url} ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
