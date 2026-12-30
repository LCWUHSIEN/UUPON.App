import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";
import { switchMember } from "./facts";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);

const latte = { itemId: "redemption-cloudbean-latte", expectedPoints: 40, requestId: "00000000-0000-4000-8000-0000000000aa" };
const friend = { "x-member": "demo-friend" };

test("鈴鐺顯示未讀則數；只打開清單不會變成已讀，點開單則才算（ADR 0031）", async ({ page, request }) => {
  const redeemed = await request.post("/api/member/redemptions", { headers: friend, data: latte });
  expect(redeemed.ok()).toBe(true);
  // 兩張票券、兩則通知，才分得出「點開一則」和「全部標為已讀」
  expect((await request.post("/api/member/redemptions", { headers: friend,
    data: { ...latte, requestId: "00000000-0000-4000-8000-0000000000ab" } })).ok()).toBe(true);
  const { ticketId } = await redeemed.json();
  // 票券期限前 6 天
  await request.put("/api/settings/display-time", { data: { displayTime: "2027-01-25T10:00" } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/me");
  await switchMember(page, "小樂");
  const bell = page.getByRole("link", { name: /通知/ }).first();
  await expect(bell).toHaveAccessibleName(/通知，\d+ 則未讀/);
  const before = Number((await bell.getAttribute("aria-label"))!.match(/\d+/)![0]);
  expect(before).toBeGreaterThan(1);
  await page.screenshot({ path: evidence("notifications/1-unread.png") });

  await bell.click();
  await expect(page.getByRole("heading", { level: 1, name: "通知" })).toBeVisible();
  const notice = page.getByTestId(`notice-ticket-expiring:${ticketId}:7`);
  await expect(notice).toContainText("還有 6 天");
  await expect(notice.getByText("新", { exact: true })).toBeVisible();
  await expect(bell).toHaveAccessibleName("關閉通知");
  await page.screenshot({ path: evidence("notifications/2-list.png"), fullPage: true });

  // 只打開清單，離開後未讀則數不變
  await page.goto("/me");
  await expect(bell).toHaveAccessibleName(`通知，${before} 則未讀`);
  await page.goto("/notifications");
  // 用鍵盤打開也算
  await notice.getByRole("link").press("Enter");
  await expect(page).toHaveURL(`/tickets/${ticketId}`);
  await expect(bell).toHaveAccessibleName(`通知，${before - 1} 則未讀`);
  // 重新整理後仍是已讀，其他則仍未讀
  await page.reload();
  await expect(bell).toHaveAccessibleName(`通知，${before - 1} 則未讀`);
  await page.goto("/notifications");
  await expect(page.getByText(`${before - 1} 則未讀，點開後才算已讀`)).toBeVisible();
  await expect(notice.getByText("新", { exact: true })).toHaveCount(0);

  // 一次全部標示
  await page.getByRole("button", { name: "全部標為已讀" }).click();
  await expect(page.getByRole("button", { name: "全部標為已讀" })).toHaveCount(0);
  await expect(page.getByText("新", { exact: true })).toHaveCount(0);
  await page.goto("/me");
  await expect(bell).toHaveAccessibleName("通知");
  // 每位會員的已讀分開；點卡片空白處也算打開
  await request.put("/api/settings/display-time", { data: { displayTime: "2026-12-20T10:00" } });
  await switchMember(page, "小安");
  await expect(bell).toHaveAccessibleName(/通知，\d+ 則未讀/);
  const others = Number((await bell.getAttribute("aria-label"))!.match(/\d+/)![0]);
  await page.goto("/notifications");
  await page.getByTestId(/^notice-/).first().click({ position: { x: 300, y: 30 } });
  await expect(page).not.toHaveURL(/notifications/);
  await expect(bell).toHaveAccessibleName(others > 1 ? `通知，${others - 1} 則未讀` : "通知");
});

test("在通知頁再按一次鈴鐺，回到打開通知之前的頁面", async ({ page }) => {
  const bell = page.locator('main > a[href="/notifications"]');
  const close = page.getByRole("link", { name: "關閉通知" });
  await page.goto("/brands/brand-haoshi");
  for (let i = 0; i < 2; i++) {
    await bell.click();
    await expect(page.getByRole("heading", { level: 1, name: "通知" })).toBeVisible();
    if (i === 1) await page.reload(); // 重新整理後仍記得上一頁
    await close.click();
    await expect(page).toHaveURL("/brands/brand-haoshi");
  }
  // 點通知進入內容，再從內容打開與關閉通知，回到內容
  await bell.click();
  await page.getByRole("link", { name: "生日快樂！送你 50 點" }).click();
  await expect(page).toHaveURL("/birthday");
  await bell.click();
  await close.click();
  await expect(page).toHaveURL("/birthday");
  // 直接打開通知網址時沒有上一頁，回首頁
  await page.goto("/notifications");
  await close.click();
  await expect(page).toHaveURL("/");
});

test("新活動與推薦活動會通知；設定興趣後，符合的排在前面", async ({ page, request }) => {
  const { categories } = await (await request.get("/api/member/interests")).json();
  await request.put("/api/member/interests", { data: { categoryIds: [categories.find((c: { name: string }) => c.name === "餐飲").id] } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/notifications");
  const first = page.getByTestId(/^notice-campaign:/).first();
  await expect(first).toContainText("推薦活動");
  await expect(first).toContainText("好食堂");
  await page.screenshot({ path: evidence("notifications/3-campaigns.png"), fullPage: true });
});

test("生日當月從通知領取生日禮，點數入帳後通知消失", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/notifications");
  await page.getByRole("link", { name: "生日快樂！送你 50 點" }).click();
  await expect(page.getByText("領取期限：2026-12-31（含當日），每年一次。")).toBeVisible();
  await page.screenshot({ path: evidence("notifications/4-birthday.png") });
  await page.getByRole("button", { name: "領取 50 點" }).click();
  await expect(page.getByText("已領取，點數餘額 50 點。")).toBeVisible();
  await expect(page.getByRole("button", { name: "領取 50 點" })).toHaveCount(0);
  await page.screenshot({ path: evidence("notifications/5-birthday-claimed.png") });
  await page.getByRole("link", { name: "點數紀錄" }).click();
  await expect(page.getByText("生日禮")).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByTestId(/^notice-campaign:/).first()).toBeVisible();
  await expect(page.getByTestId(/^notice-birthday-gift/)).toHaveCount(0);
  await page.goto("/birthday");
  await expect(page.getByText("你已經領取今年的生日禮。")).toBeVisible();
});

test("「個人」頁在生日當月直接領取生日禮，不換頁；領取後再進來或不是生日當月就不顯示", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/me");
  const card = page.getByTestId("birthday-card");
  await expect(card).toContainText("2026-12-31（含當日）前可以領取");
  await expect(card.getByRole("button", { name: "領取 50 點" })).toBeVisible();
  await page.screenshot({ path: evidence("notifications/6-me-birthday.png") });
  await card.getByRole("button", { name: "領取 50 點" }).click();
  await expect(card.getByRole("status")).toHaveText("已領取生日禮，取得 50 點。");
  await expect(page).toHaveURL("/me");
  await expect(page.getByTestId("points-balance")).toContainText("50");
  await expect(card.getByRole("button")).toHaveCount(0);
  await page.screenshot({ path: evidence("instant-claim/3-me-gift.png") });
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "興趣設定" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(card).toHaveCount(0);
  await switchMember(page, "小樂");
  await page.waitForLoadState("networkidle");
  await expect(card).toHaveCount(0);
});

test("各寬度的通知頁都沒有左右捲動", async ({ page }) => {
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { level: 1, name: "通知" })).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});

test("鈴鐺和第一列並排，不壓到標題與返回連結", async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/tickets", "/brands/brand-cloudbean", "/stores/store-cloudbean-xinyi", "/tasks/campaign-dailypick-survey"]) {
      await page.goto(path);
      const title = page.getByRole("heading", { level: 1 });
      await expect(title).toBeVisible();
      const bell = (await page.getByRole("link", { name: /^通知/ }).boundingBox())!;
      const first = title.or(page.getByRole("main").getByRole("link", { name: /^(←|返回)/ }));
      for (const item of await first.all()) {
        const box = (await item.boundingBox())!;
        const apart = box.x + box.width <= bell.x || box.y >= bell.y + bell.height;
        expect(apart, `${path} ${width}`).toBe(true);
      }
      // 沒有另外佔一列
      expect((await first.first().boundingBox())!.y, `${path} ${width}`).toBeLessThan(bell.y + bell.height);
    }
  }
});
