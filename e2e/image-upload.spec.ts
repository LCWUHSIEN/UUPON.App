import { execFileSync } from "node:child_process";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { evidence } from "./evidence";

/* 點鑽人員上傳品牌商標、活動圖與商品圖，會員端換成上傳的圖片。 */

const photo = "src/shared/coffee.webp"; // 960×600
const icon = "src/web/ui/brand/points-icon.png";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}
test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const loaded = (image: Locator) => expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

async function edit(page: Page, tab: "品牌" | "產品或服務", name: string) {
  await page.goto("/admin/catalog");
  await page.getByRole("button", { name: tab, exact: true }).click();
  await page.getByRole("button", { name: `編輯 ${name}` }).click();
}
async function save(page: Page) {
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "已儲存" })).toBeVisible();
}

test("上傳品牌商標與活動圖：先預覽，儲存後會員端換成新圖；移除後回到示意圖", async ({ page }) => {
  await edit(page, "品牌", "日日選物");
  await expect(page.getByText("尚未上傳，會員端顯示示意圖。")).toHaveCount(2);
  await page.getByLabel("上傳商標").setInputFiles(icon);
  await page.getByLabel("上傳活動圖").setInputFiles(photo);
  for (const name of ["商標預覽", "手機預覽", "電腦預覽"]) {
    await expect(page.getByRole("img", { name })).toBeVisible();
    await loaded(page.getByRole("img", { name }));
  }
  await page.screenshot({ path: evidence("images/1-brand-upload.png"), fullPage: true });
  // 還沒儲存，會員端不變
  expect((await (await page.request.get("/api/admin/brands")).json()).items.every((b: { logoUrl: unknown }) => b.logoUrl === null)).toBe(true);
  await save(page);

  await page.goto("/");
  const cardPhoto = page.getByTestId("earn-campaign-dailypick-survey").locator("img").first();
  await expect(cardPhoto).toHaveAttribute("src", /^\/api\/images\//);
  await loaded(cardPhoto);
  await page.goto("/rewards");
  const mallImages = page.getByTestId("redemption-redemption-dailypick-cup").locator("img");
  await expect(mallImages.nth(1)).toHaveAttribute("src", /^\/api\/images\//);
  await loaded(mallImages.nth(1));

  await edit(page, "品牌", "日日選物");
  await page.getByRole("button", { name: "移除商標" }).click();
  await save(page);
  await page.goto("/rewards");
  await expect(mallImages.nth(1)).not.toHaveAttribute("src", /^\/api\/images\//);
});

test("上傳品牌商標後，首頁的品牌圖卡換成新商標", async ({ page }) => {
  await edit(page, "品牌", "好食堂");
  await page.getByLabel("上傳商標").setInputFiles(icon);
  await expect(page.getByRole("img", { name: "商標預覽" })).toBeVisible();
  await save(page);
  await page.goto("/");
  const tileLogo = page.getByRole("list", { name: "品牌圖卡" }).getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "好食堂", exact: true }) }).locator(".ui-brand-tile-logo");
  await expect(tileLogo).toHaveAttribute("src", /^\/api\/images\//);
  await loaded(tileLogo);
});

test("上傳商品圖後，商城商品卡換成新圖；大圖會先縮小", async ({ page }) => {
  await edit(page, "產品或服務", "燕麥拿鐵");
  await page.getByLabel("上傳商品圖").setInputFiles(photo);
  await expect(page.getByRole("img", { name: "商品卡預覽" })).toBeVisible();
  await save(page);
  await page.goto("/rewards");
  const image = page.getByTestId("redemption-redemption-cloudbean-latte").locator("img").first();
  await expect(image).toHaveAttribute("src", /^\/api\/images\//);
  await loaded(image);
  // 原圖寬 960，縮小到長邊 800
  expect(await image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(800);
  await page.screenshot({ path: evidence("images/2-mall-uploaded.png"), fullPage: true });
});

test("新增品牌時可以一起上傳商標", async ({ page }) => {
  await page.goto("/admin/catalog");
  await page.getByRole("button", { name: "新增品牌", exact: true }).click();
  await page.getByLabel("品牌名稱").fill("測試品牌");
  await page.getByLabel("上傳商標").setInputFiles(icon);
  await save(page);
  const { items } = await (await page.request.get("/api/admin/brands")).json() as { items: { name: string; logoUrl: string | null }[] };
  expect(items.find((b) => b.name === "測試品牌")?.logoUrl).toMatch(/^\/api\/images\//);
});

test("選了不是圖片的檔案時說明原因，原本的內容不變", async ({ page }) => {
  await edit(page, "品牌", "日日選物");
  await page.getByLabel("上傳商標").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("不是圖片") });
  await expect(page.getByRole("alert").filter({ hasText: "讀不到這張圖片，請改用 JPG、PNG 或 WebP。" })).toBeVisible();
  await expect(page.getByRole("img", { name: "商標預覽" })).toHaveCount(0);
});

test("圖片上傳失敗時保留表單與圖片，再按一次儲存就能補傳", async ({ page }) => {
  await edit(page, "品牌", "日日選物");
  await page.getByLabel("簡介").fill("新的簡介");
  await page.getByLabel("上傳商標").setInputFiles(icon);
  await expect(page.getByRole("img", { name: "商標預覽" })).toBeVisible();
  await page.route("**/api/admin/brands/*/logo", (route) => route.abort());
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "文字已儲存，但圖片沒有存成功" })).toBeInViewport();
  await expect(page.getByRole("img", { name: "商標預覽" })).toBeVisible();
  await page.unrouteAll();
  await save(page);
  await expect(page.getByRole("cell", { name: "新的簡介" })).toBeVisible();
});

test("各寬度的上傳表單沒有整頁左右捲動", async ({ page }) => {
  await edit(page, "品牌", "日日選物");
  await page.getByLabel("上傳活動圖").setInputFiles(photo);
  await expect(page.getByRole("img", { name: "電腦預覽" })).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});

test("活動圖片可更換與移除，會員端預覽、任務卡與活動頁一致", async ({ page }) => {
  const id = "campaign-cloudbean-survey";
  await page.goto(`/admin/campaigns/${id}`);
  const savePhoto = async () => {
    await page.getByRole("button", { name: "儲存修改" }).click();
    await expect(page.getByRole("button", { name: "儲存修改" })).toBeDisabled();
  };
  const preview = page.getByRole("img", { name: "手機預覽" });
  await page.getByLabel("上傳活動圖片").setInputFiles(photo);
  await expect(preview).toHaveAttribute("src", /^blob:/);
  await savePhoto();
  await expect(preview).toHaveAttribute("src", /^\/api\/images\//);
  await page.getByRole("button", { name: "移除活動圖片" }).click();
  await savePhoto();
  await expect(preview).toHaveCount(0);
  await page.getByLabel("上傳活動圖片").setInputFiles(icon);
  await expect(preview).toHaveAttribute("src", /^blob:/);
  await page.getByLabel("更換活動圖片").setInputFiles(photo);
  await expect.poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(960);
  await savePhoto();
  await expect(preview).toHaveAttribute("src", /^\/api\/images\//);
  const src = await preview.getAttribute("src");
  await page.getByRole("button", { name: "會員端預覽" }).click();
  const image = page.getByTestId("campaign-photo");
  await expect(image).toHaveAttribute("src", src!);
  await loaded(image);
  await page.screenshot({ animations: "disabled", path: evidence("issue-85/preview.png") });
  await page.getByRole("button", { name: "關閉預覽" }).click();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByRole("cell", { name: "核准並發布" })).toBeVisible();
  await page.goto("/surveys");
  const card = page.getByTestId(`campaign-${id}`).or(page.getByTestId(`recommendation-${id}`));
  await expect(card.locator("img").first()).toHaveAttribute("src", src!);
  await card.screenshot({ path: evidence("issue-85/card.png") });
  await page.getByRole("link", { name: "品牌問卷：雲豆咖啡新品" }).click();
  await expect(image).toHaveAttribute("src", src!);
  await loaded(image);
  await page.screenshot({ path: evidence("issue-85/task.png") });
});

test("模擬產生圖片，重新整理後仍能選用並發布", async ({ page }) => {
  await page.goto("/admin/campaigns/campaign-cloudbean-survey");
  const generate = page.getByRole("button", { name: "產生圖片", exact: true });
  for (let i = 1; i <= 3; i++) {
    await generate.click();
    await expect(page.getByRole("button", { name: "選用第 " + i + " 張" })).toBeVisible();
  }
  await page.reload();
  await expect(generate).toBeDisabled();
  const choice = page.getByRole("img", { name: "第 2 張｜完整場景預覽" });
  for (const img of await page.getByRole("img", { name: /^第 .*預覽$/ }).all()) await loaded(img);
  await loaded(choice);
  const src = await choice.getAttribute("src");
  await choice.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ animations: "disabled", path: evidence("issue-86/choices.png") });
  await page.getByRole("button", { name: "選用第 2 張" }).click();
  await expect(page.getByRole("img", { name: "手機預覽" })).toHaveAttribute("src", src!);
  await expect(choice).toHaveCount(0);
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("圖片來源：模擬 AI（只驗證操作流程）", { exact: true })).toBeVisible();
});

test("新活動直接產生圖片：不建立草稿、不換頁，選好的圖片在建立草稿時一起儲存", async ({ page }) => {
  await page.goto("/admin/campaigns/new");
  const generate = page.getByRole("button", { name: "產生圖片", exact: true });
  await expect(generate).toBeDisabled();
  await expect(page.getByText("請先填寫活動名稱或活動文案，才能產生圖片。")).toBeVisible();
  await page.getByLabel("活動名稱", { exact: true }).fill("緩途車坊手工洗車");
  const copy = page.getByLabel("活動文案", { exact: true });
  await copy.fill("專業手工洗車");
  expect((await copy.boundingBox())!.y).toBeLessThan((await generate.boundingBox())!.y);
  const total = async () => (await (await page.request.get("/api/admin/campaigns")).json()).campaigns.length;
  const before = await total();

  await generate.click();
  await expect(page.getByRole("button", { name: "選用第 1 張" })).toBeVisible();
  await generate.click();
  const second = page.getByRole("img", { name: "第 2 張｜完整場景預覽" });
  await loaded(second);
  const src = await second.getAttribute("src");
  await expect(page).toHaveURL(/\/admin\/campaigns\/new$/);
  await expect(page.getByRole("heading", { name: "審核規則檢查" })).toHaveCount(0);
  await expect(copy).toHaveValue("專業手工洗車");
  expect(await total()).toBe(before);

  await page.getByRole("button", { name: "選用第 2 張" }).click();
  await expect(page.getByText("已選用第 2 張，建立草稿後生效。")).toBeVisible();
  await expect(page.getByRole("img", { name: "手機預覽" })).toHaveAttribute("src", src!);
  await generate.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ animations: "disabled", path: evidence("issue-86/generate-before-save.png") });

  await page.getByRole("button", { name: "建立草稿", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/campaigns\/(?!new)[^/]+$/);
  await expect(page.getByRole("img", { name: "手機預覽" })).toHaveAttribute("src", src!);
  await expect(page.getByText(/已產生 2／3 張/)).toBeVisible();
  await expect(page.getByRole("button", { name: /選用第/ })).toHaveCount(0);
});

test("選用後可以移除，或改成上傳自己的圖片", async ({ page }) => {
  await page.goto("/admin/campaigns/new");
  await page.getByLabel("活動名稱", { exact: true }).fill("自己的圖片");
  await page.getByRole("button", { name: "產生圖片", exact: true }).click();
  const select = page.getByRole("button", { name: "選用第 1 張" });
  const preview = page.getByRole("img", { name: "手機預覽" });
  await select.click();
  await expect(preview).toBeVisible();
  await page.getByRole("button", { name: "移除活動圖片" }).click();
  await expect(preview).toHaveCount(0);
  await select.click();
  await page.getByLabel("更換活動圖片").setInputFiles(photo);
  await expect(preview).toHaveAttribute("src", /^blob:/);
  await expect(page.getByText(/建立草稿後生效/)).toHaveCount(0);
  await page.getByRole("button", { name: "建立草稿", exact: true }).click();
  await expect(preview).toHaveAttribute("src", /^\/api\/images\//);
  // 沒有選用的候選圖片仍在，可以再換
  await expect(select).toBeVisible();
});

test("有未儲存的修改時，產生與選用圖片都不會儲存修改", async ({ page }) => {
  await page.goto("/admin/campaigns/campaign-cloudbean-survey");
  const copy = page.getByLabel("活動文案", { exact: true });
  const saved = await copy.inputValue();
  await copy.fill("還沒存的文案");
  await page.getByRole("button", { name: "產生圖片", exact: true }).click();
  await page.getByRole("button", { name: "選用第 1 張" }).click();
  await expect(page.getByRole("img", { name: "手機預覽" })).toHaveAttribute("src", /^\/api\/images\//);
  await expect(copy).toHaveValue("還沒存的文案");
  await expect(page.getByRole("button", { name: "儲存修改" })).toBeEnabled();
  await page.reload();
  await expect(copy).toHaveValue(saved);
  await expect(page.getByRole("img", { name: "手機預覽" })).toBeVisible();
});
