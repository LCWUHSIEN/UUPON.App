import { expect, test, type Page } from "@playwright/test";

/* DESIGN.md 可以自動檢查的規則：觸控範圍、間距、字級、主要動作與陰影。在手機的觸控環境執行。 */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

const paths = ["/", "/tasks", "/surveys", "/rewards", "/me", "/points", "/tickets", "/notifications", "/brands", "/brands/brand-cloudbean",
  "/stores/store-dailypick-nangang", "/tasks/campaign-haoshi-survey", "/tasks/campaign-haoshi-purchase", "/rewards/redemption-cloudbean-latte", "/search"];

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
};

/** 從中心往四個方向實際探測，連續點得到自己的範圍不到 44px 就列出來。夾在句子裡的連結與規格列（dl）的連結只看 DESIGN.md §8 的例外高度 */
const missedTargets = (page: Page) => page.evaluate(() => {
  const missed: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("a, button, select, input, textarea")) {
    const target = el.closest<HTMLElement>("label, .astryx-text-input") ?? el;
    if (el.closest("[inert]") || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") continue;
    target.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const box = target.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || getComputedStyle(target).visibility === "hidden") continue;
    const inSpec = el.closest("dl") !== null;
    const inSentence = el.classList.contains("ui-link") && [...el.parentElement!.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const own = (px: number, py: number) => { const hit = document.elementFromPoint(px, py); return hit !== null && (hit === target || target.contains(hit)); };
    /** 從中心往一個方向量，連續幾 px 都點得到自己 */
    const reach = (dx: number, dy: number) => { let n = 0; while (n < 30 && own(x + dx * n, y + dy * n)) n++; return n; };
    const [height, width] = [reach(0, -1) + reach(0, 1), reach(-1, 0) + reach(1, 0)];
    if (height < (inSpec ? 31 : 43.5) || (!inSpec && !inSentence && width < 43.5)) {
      missed.push(`${(el.getAttribute("aria-label") ?? target.textContent ?? el.tagName).trim().slice(0, 20)} ${width}×${height}`);
    }
  }
  return missed;
});

for (const width of [320, 390]) {
  test(`${width}px 每個按鈕與連結實際點得到的範圍至少 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of paths) {
      await open(page, path);
      expect.soft(await missedTargets(page), path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}

test("區塊之間的距離至少是標題到內容的 2 倍", async ({ page }) => {
  for (const path of ["/", "/surveys", "/me", "/brands/brand-cloudbean"]) {
    await open(page, path);
    const gaps = await page.evaluate(() => [...document.querySelectorAll("main section[aria-labelledby]")].flatMap((section) => {
      const [title, before] = [section.querySelector("h2")!, section.previousElementSibling];
      const head = title.closest('[data-direction="horizontal"]') ?? title;
      const content = head.nextElementSibling;
      // 緊接在大標題後的第一個區塊疊在風景上，另外規定
      if (!before || !content || before.tagName === "H1") return [];
      return [{ title: title.textContent, outside: section.getBoundingClientRect().top - before.getBoundingClientRect().bottom, inside: content.getBoundingClientRect().top - head.getBoundingClientRect().bottom }];
    }));
    expect(gaps.length, path).toBeGreaterThan(0);
    for (const { title, outside, inside } of gaps) expect(outside, `${path} ${title}`).toBeGreaterThanOrEqual(inside * 2);
  }
});

test("會員端的字級只有規定的幾種", async ({ page }) => {
  // 12 徽章數字、14 說明、16 內文與卡片標題、19 區塊標題與點數、22 品牌圖卡、26 大標題、36 點數餘額
  const allowed = [12, 14, 16, 19, 22, 26, 36];
  for (const path of paths) {
    await open(page, path);
    const sizes = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main *")]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && !el.closest("[inert]"))
      .map((el) => Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10));
    // 餘額的大數字在窄螢幕跟著縮小
    expect([...new Set(sizes)].filter((size) => !allowed.includes(size) && !(size > 26 && size < 36)), path).toEqual([]);
  }
});

test("實心綠只給會動到點數或票券的動作；換頁的入口用淡底，還換不起的商品不畫成按鈕", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByTestId("ready-rewards").getByRole("button", { name: "領取" })).toHaveCSS("background-color", "rgb(58, 119, 38)");
  await expect(page.getByTestId("points-balance").getByRole("link", { name: /去賺點數|點數紀錄/ }).last()).not.toHaveCSS("background-color", "rgb(58, 119, 38)");
  await page.route("**/api/member/points", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), balance: 0 } });
  });
  await open(page, "/rewards");
  await expect(page.getByRole("button", { name: /^還差/ }).first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("觸控走一遍：分頁、返回、通知清單、整張卡片與展示列都點得到", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link", { name: "個人" }).tap();
  await expect(page).toHaveURL(/\/me$/);
  await page.getByRole("link", { name: "我的票券" }).tap();
  await expect(page).toHaveURL(/\/tickets$/);
  // 點在文字上方 18px，仍在返回連結的範圍內
  const back = (await page.getByRole("link", { name: "返回個人" }).boundingBox())!;
  expect(back.height).toBeGreaterThanOrEqual(44);
  await page.touchscreen.tap(back.x + 20, back.y + back.height / 2 - 18);
  await expect(page).toHaveURL(/\/me$/);
  await page.getByRole("link", { name: /^通知/ }).tap();
  await page.getByTestId(/^notice-/).filter({ hasText: "日日選物購物" }).tap();
  await expect(page).toHaveURL(/\/tasks\/campaign-dailypick-purchase$/);
  await page.getByRole("button", { name: /^展示模式/ }).tap();
  await expect(page.getByLabel("示範會員")).toBeVisible();
  // 點輸入框的邊緣（不是文字那一行）也會進入輸入
  await open(page, "/search");
  const input = page.getByRole("textbox").first();
  const box = (await input.boundingBox())!;
  await page.touchscreen.tap(box.x + 40, box.y - 6);
  await expect(input).toBeFocused();
});
