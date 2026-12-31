import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

test.beforeEach(() => {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
});

for (const width of [320, 390]) {
  test(`${width}px：從鈴鐺左邊開始搜尋，結果分三組，返回後保留關鍵字與結果`, async ({ page }) => {
    const aiCalls: string[] = [];
    page.on("request", (r) => { if (/\/api\/member\/(search\/ai|assistant)/.test(r.url())) aiCalls.push(r.url()); });
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.getByRole("link", { name: "智慧搜尋" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "智慧搜尋" })).toBeVisible();
    const input = page.getByRole("textbox", { name: "關鍵字" });
    await expect(input).toBeFocused();
    await page.screenshot({ path: evidence(`smart-search/${width}-1-empty.png`) });
    await input.fill("晴茶飲");
    await input.press("Enter");
    await expect(page.getByText(/^找到 \d+ 個任務、\d+ 件商品、1 個品牌。$/)).toBeVisible();
    for (const name of ["任務", "商品", "品牌"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: evidence(`smart-search/${width}-2-results.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    for (const [region, link, url] of [
      ["任務", /晴茶飲冬季新口味/, /\/tasks\/campaign-sunnytea-survey$/],
      ["商品", /珍珠奶茶/, /\/rewards\/redemption-sunnytea-milktea$/],
      ["品牌", /晴茶飲/, /\/brands\/brand-sunnytea$/],
    ] as const) {
      await page.getByRole("region", { name: region, exact: true }).getByRole("link", { name: link }).first().click();
      await expect(page).toHaveURL(url);
      await page.goBack();
      await expect(input).toHaveValue("晴茶飲");
      await expect(page.getByText(/^找到 /)).toBeVisible();
    }
    expect(aiCalls).toEqual([]);
  });
}

test("找不到時說明活動已結束，並列出相近項目", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/smart-search");
  await page.getByRole("textbox", { name: "關鍵字" }).fill("秋季飲品");
  await page.getByRole("button", { name: "搜尋" }).click();
  await expect(page.getByText("「雲豆咖啡秋季飲品回饋」活動已在 2026-11-30 結束。")).toBeVisible();
  await expect(page.getByRole("heading", { name: "相近的項目" })).toBeVisible();
  await expect(page.getByRole("link", { name: /燕麥拿鐵/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: evidence("smart-search/390-3-not-found.png"), fullPage: true });
});

test("會員端每一頁都有搜尋圖示，在鈴鐺左邊，不壓到標題與返回連結", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/tasks", "/surveys", "/rewards", "/me", "/notifications", "/smart-search?q=茶", "/search", "/birthday", "/points", "/tickets", "/brands",
      "/tasks/completed", "/tasks/campaign-dailypick-survey", "/rewards/redemption-cloudbean-latte", "/brands/brand-cloudbean", "/stores/store-cloudbean-xinyi"]) {
      await page.goto(path);
      const title = page.getByRole("heading", { level: 1 });
      await expect(title, path).toBeVisible();
      const search = (await page.getByRole("link", { name: "智慧搜尋", exact: true }).boundingBox())!;
      const bell = (await page.getByRole("link", { name: /通知/ }).first().boundingBox())!;
      expect(search.x + search.width, path).toBeLessThanOrEqual(bell.x);
      expect(Math.abs(search.y - bell.y), path).toBeLessThanOrEqual(1);
      for (const item of await title.or(page.getByRole("main").getByRole("link", { name: /^返回/ })).all()) {
        const box = (await item.boundingBox())!;
        expect(box.x + box.width <= search.x || box.y >= search.y + search.height, `${width} ${path}`).toBe(true);
      }
    }
  }
});
