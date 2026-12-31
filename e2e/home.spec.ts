import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 會員首頁（ADR 0038）：點數、立即累點、熱門兌點商品、品牌圖卡。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const earn = (page: Page) => page.getByRole("region", { name: "立即累點" });
const rows = (page: Page) => earn(page).getByRole("listitem");

/** 第 count 列完整在畫面內，而且在底部導覽列上方 */
async function expectAboveNav(page: Page, count: number) {
  await expect(rows(page)).toHaveCount(count);
  const last = (await rows(page).nth(count - 1).boundingBox())!;
  const nav = (await page.getByRole("navigation", { name: "會員端導覽" }).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(nav.y);
}

test("區塊依序是點數、立即累點、熱門兌點商品、品牌圖卡；沒有類別篩選與首頁精選", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["立即累點", "熱門兌點商品", "合作品牌"]);
  await expect(page.getByRole("group", { name: "品牌類別" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "熱門兌點商品" }).getByRole("listitem")).toHaveCount(3);
  const tiles = page.getByRole("list", { name: "品牌圖卡" }).getByRole("listitem");
  await expect(tiles).toHaveCount(5);
  const [a, b, c] = await Promise.all([0, 1, 2].map(async (i) => (await tiles.nth(i).boundingBox())!));
  if (page.viewportSize()!.width < 640) {
    expect(Math.round(a!.y)).toBe(Math.round(b!.y));
    expect(c!.y).toBeGreaterThan(a!.y);
  }
  await page.getByRole("link", { name: "看全部品牌" }).click();
  await expect(page).toHaveURL(/\/brands$/);
});

test("390×664 不必捲動就看完立即累點；含生日禮的四列也一樣", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/");
  await expect(rows(page).first()).toContainText("生日禮");
  await expectAboveNav(page, 4);
  await page.screenshot({ path: evidence("home/390x664-birthday.png") });
  await earn(page).getByRole("button", { name: "領取" }).click();
  await expect(earn(page)).toContainText("已領取生日禮");
  await expect(rows(page)).toHaveCount(3);
  await page.reload();
  await expectAboveNav(page, 3);
  await page.screenshot({ path: evidence("home/390x664.png") });
});

test("立即累點列出兩份問卷與簽到；首頁直接簽到", async ({ page }) => {
  await page.goto("/");
  await expect(rows(page)).toHaveText([/生日禮/, /日日選物環保習慣.*2 題.*\+50 點/, /.*1 題.*\+30 點/, /每日簽到.*已簽到 6／7 天/]);
  await earn(page).getByRole("button", { name: "簽到" }).click();
  await expect(rows(page).last()).toContainText("已簽到 7／7 天");
  await expect(earn(page).getByRole("button", { name: "今天已簽到" })).toBeDisabled();
  await earn(page).getByRole("link", { name: "日日選物環保習慣" }).click();
  await expect(page).toHaveURL(/\/tasks\/campaign-dailypick-survey$/);
});

test("容易的問卷都做完時指向其他活動", async ({ page }) => {
  await page.route("**/api/member/home", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: { ...json, easyTasks: [] } });
  });
  await page.goto("/");
  await earn(page).getByRole("link", { name: "看看其他活動" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
});

test("320 與 390 寬度沒有水平捲動，文字不截斷", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(rows(page)).toHaveCount(4);
    await expect(page.getByRole("list", { name: "品牌圖卡" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
    const clipped = await page.locator(".ui-earn-title, .ui-earn-note, .ui-brand-tile-title")
      .evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline").length);
    expect(clipped, `${width}px`).toBe(0);
    await page.screenshot({ path: evidence(`home/${width}.png`), fullPage: true });
  }
});
