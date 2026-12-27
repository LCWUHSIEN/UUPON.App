import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { demoAnswers } from "./facts";

/* 商城的商品卡：品牌、商品圖、名稱、類別、點數、兌換按鈕；同一排的卡片一樣高。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const card = (page: Page, id: string) => page.getByTestId(`redemption-redemption-${id}`);
const box = async (page: Page, id: string) => {
  await card(page, id).scrollIntoViewIfNeeded();
  return (await card(page, id).boundingBox())!;
};
const size = async (page: Page, id: string) => {
  const { width, height } = await box(page, id);
  return { width, height };
};

for (const [id, brand, name, kind, points] of [
  ["cloudbean-latte", "雲豆咖啡", "燕麥拿鐵兌換券", "優惠券", "40 點"],
  ["cloudbean-beans", "雲豆咖啡", "季節單品豆", "商品", "60 點"],
  ["dailypick-cup", "日日選物", "環保隨行杯", "商品", "80 點"],
]) {
  test(`${name}：卡片列出品牌商標與名稱、商品圖、類別與點數；實體商品不寫「券」`, async ({ page }) => {
    await page.goto("/rewards");
    const c = card(page, id);
    await expect(c.getByRole("heading", { level: 2 })).toHaveText(name);
    for (const text of [brand, kind, points]) await expect(c.getByText(text, { exact: true })).toBeVisible();
    // 商品圖、商標、點數圖示
    const images = c.locator("img");
    await expect(images).toHaveCount(3);
    for (const image of await images.all()) {
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(c.getByRole("button", { name: /兌換/ })).toBeVisible();
  });
}

test("名稱一行時不留空白；較長的名稱最多兩行，同一排仍一樣高", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rewards");
  const cards = page.getByTestId(/^redemption-/);
  await expect(cards).toHaveCount(12);
  for (const c of await cards.all()) {
    const title = (await c.getByRole("heading").boundingBox())!;
    const points = (await c.locator(".ui-points").boundingBox())!;
    expect(title.height).toBeLessThan(30);
    expect(points.y - title.y - title.height).toBeLessThanOrEqual(8);
    expect((await c.boundingBox())!.height).toBeLessThanOrEqual(300);
  }
  const line = (await size(page, "cloudbean-latte")).height;
  // 換成很長的名稱：只多一行，多的截斷
  await page.route("**/api/member/redemption-items", async (route) => {
    const body = await (await route.fetch()).json() as { items: { id: string; title: string }[] };
    for (const item of body.items) if (item.id === "redemption-cloudbean-latte") item.title = "雲豆咖啡超大杯冰燕麥拿鐵加購季節限定手工餅乾買一送一平日下午兌換券";
    await route.fulfill({ json: body });
  });
  await page.reload();
  await expect(card(page, "cloudbean-latte").getByRole("heading")).toHaveText(/^超大杯/);
  const long = await box(page, "cloudbean-latte");
  expect(long.height - line).toBeGreaterThan(10);
  expect(long.height - line).toBeLessThan(30);
  const row = (await Promise.all((await cards.all()).map(async (c) => (await c.boundingBox())!))).filter((b) => Math.abs(b.y - long.y) < 1);
  expect(row).toHaveLength(2);
  for (const b of row) expect(Math.abs(b.height - long.height)).toBeLessThan(1);
});

test("手機一排兩張、平板三張、電腦四張，同一排一樣大", async ({ page }) => {
  for (const [width, columns] of [[320, 2], [390, 2], [430, 2], [640, 3], [1280, 4]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/rewards");
    const cards = page.getByTestId(/^redemption-/);
    await expect(cards).toHaveCount(12);
    const boxes = await Promise.all((await cards.all()).map(async (c) => (await c.boundingBox())!));
    expect(boxes.filter((b) => Math.abs(b.y - boxes[0].y) < 1), `${width}`).toHaveLength(columns);
    for (const b of boxes) {
      expect(Math.abs(b.width - boxes[0].width)).toBeLessThan(1);
      const first = boxes.find((x) => Math.abs(x.y - b.y) < 1)!;
      expect(Math.abs(b.height - first.height)).toBeLessThan(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("按兌換後在對話框確認，卡片大小不變；Esc 取消不扣點，游標回到按鈕", async ({ page, request }) => {
  const survey = "campaign-cloudbean-survey";
  expect((await request.post(`/api/admin/campaigns/${survey}/actions`, { data: { actor: "E2E", action: "approve-and-publish" } })).ok()).toBe(true);
  expect((await request.post(`/api/member/tasks/${survey}/survey`, { data: { answers: demoAnswers } })).ok()).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rewards");
  const redeem = card(page, "cloudbean-latte").getByRole("button", { name: "兌換" });
  await expect(redeem).toBeEnabled();
  await expect(card(page, "cloudbean-beans").getByRole("button")).toHaveText("還差 10 點");
  await expect(card(page, "cloudbean-beans").getByRole("button")).toBeDisabled();
  // 還差幾點是會員需要看的內容，停用時不淡化
  await expect(card(page, "cloudbean-beans").getByRole("button")).toHaveCSS("opacity", "1");
  const before = await size(page, "cloudbean-latte");

  await redeem.click();
  const dialog = page.getByRole("dialog", { name: "雲豆咖啡燕麥拿鐵兌換券" });
  await expect(dialog).toContainText("確定用 40 點兌換？");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(redeem).toBeFocused();
  await expect(page.getByText("點數餘額 50 點")).toBeVisible();

  await redeem.click();
  await dialog.getByRole("button", { name: "確認兌換" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "兌換成功，已扣除 40 點" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "查看票券" })).toBeVisible();
  await dialog.getByRole("button", { name: "繼續逛" }).click();
  await expect(page.getByText("點數餘額 10 點")).toBeVisible();
  expect(await size(page, "cloudbean-latte")).toEqual(before);
});

test("點卡片的圖片進入商品頁，看得到適用門市", async ({ page }) => {
  await page.goto("/rewards");
  const b = await box(page, "dailypick-cup");
  await page.mouse.click(b.x + b.width / 2, b.y + 40);
  await expect(page).toHaveURL(/\/rewards\/redemption-dailypick-cup$/);
  await expect(page.getByRole("link", { name: "日日選物 南港店" })).toBeVisible();
});

test("手機用區域網路網址（沒有 HTTPS）開啟時也能兌換", async ({ page, request }) => {
  const survey = "campaign-cloudbean-survey";
  expect((await request.post(`/api/admin/campaigns/${survey}/actions`, { data: { actor: "E2E", action: "approve-and-publish" } })).ok()).toBe(true);
  expect((await request.post(`/api/member/tasks/${survey}/survey`, { data: { answers: demoAnswers } })).ok()).toBe(true);
  // 不是 HTTPS 也不是 localhost 時，瀏覽器不提供 crypto.randomUUID
  await page.addInitScript(() => { Object.defineProperty(Crypto.prototype, "randomUUID", { value: undefined }); });
  await page.goto("/rewards");
  await card(page, "cloudbean-latte").getByRole("button", { name: "兌換" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功，已扣除 40 點" })).toBeVisible();
});
