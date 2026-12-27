import { expect, test, type Page } from "@playwright/test";

/* 點鑽管理端外框：上方選單；展示控制平常收合，點開才顯示。 */

const nav = (page: Page) => page.getByRole("navigation", { name: "點鑽管理端導覽" });
const controls = (page: Page) => page.getByRole("region", { name: "展示控制" });
const height = async (page: Page, name: string) => (await nav(page).getByRole("link", { name, exact: true }).boundingBox())!.height;

test("選單標示目前頁面；活動的子頁仍標示活動", async ({ page }) => {
  for (const [url, name] of [
    ["/admin", "活動"],
    ["/admin/campaigns/new", "活動"],
    ["/admin/campaigns/generate", "活動"],
    ["/admin/campaigns/campaign-haoshi-purchase", "活動"],
    ["/admin/catalog", "品牌與門市"],
    ["/admin/redemptions", "兌換紀錄"],
    ["/admin/operations", "操作紀錄"],
    ["/admin/issues", "系統問題"],
  ]) {
    await page.goto(url);
    await expect(nav(page).locator('[aria-current="page"]')).toHaveText([name]);
  }
});

test("前往會員端維持文字連結，高度和選單項目一致", async ({ page }) => {
  await page.goto("/admin");
  const exit = nav(page).getByRole("link", { name: "前往會員端" });
  await expect(exit).toHaveCSS("text-decoration-line", "underline");
  expect(await height(page, "前往會員端")).toBe(await height(page, "品牌與門市"));
  await exit.click();
  await expect(page).toHaveURL("/");
});

for (const [width, tall] of [[320, 700], [390, 844], [640, 900], [767, 900], [768, 900], [844, 390], [1023, 900], [1024, 900], [1280, 900], [1440, 900]]) {
  test(`${width}×${tall}：選單與展示控制看得到、可操作，整頁沒有左右捲動`, async ({ page }) => {
    await page.setViewportSize({ width, height: tall });
    await page.goto("/admin/redemptions");
    const collapsed = width < 768;
    const menu = page.getByRole("button", { name: "選單" });
    const toggle = page.getByRole("button", { name: /^展示控制/ });
    const operator = controls(page).getByLabel("操作者", { exact: true });
    const catalog = nav(page).getByRole("link", { name: "品牌與門市" });
    if (collapsed) {
      await expect(catalog).toBeHidden();
    } else {
      await expect(menu).toBeHidden();
    }
    // 收合時和選單在同一列，不另外佔一整排
    await expect(operator).toBeHidden();
    await expect(toggle).toContainText("小美");
    const [bar, button] = [(await page.getByRole("banner").boundingBox())!, (await toggle.boundingBox())!];
    expect(bar.height).toBeLessThanOrEqual(button.height + 24);
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await operator.fill("阿明");
    await expect(controls(page).getByLabel("展示時間", { exact: true })).toBeVisible();
    await expect(controls(page).getByLabel("角色", { exact: true })).toBeVisible();
    await expect(controls(page).getByRole("checkbox")).toHaveCount(0);
    if (collapsed) await menu.click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await catalog.click();
    await expect(page.getByRole("heading", { name: "品牌與門市", level: 1 })).toBeVisible();
    // 換頁後選單收起
    if (collapsed) await expect(menu).toHaveAttribute("aria-expanded", "false");
  });
}
