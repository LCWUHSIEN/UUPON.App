import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/* 協作者介面回饋的回歸測試：只看會員與點鑽人員看得到的結果。 */

const bakery = "campaign-wheatfield-demo";
const coffeeSurvey = "campaign-cloudbean-survey";
const coffeePurchase = "campaign-cloudbean-purchase";
const latte = "redemption-cloudbean-latte";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function act(request: APIRequestContext, id: string, actions: string[]) {
  for (const action of actions) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action } })).ok()).toBe(true);
  }
}

async function expectInsideViewport(page: Page, locator: ReturnType<Page["locator"]>) {
  const width = page.viewportSize()!.width;
  for (const el of await locator.all()) {
    const box = await el.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }
}

test("點數不夠時，主按鈕寫還差幾點並帶會員去賺點數；現成的獎勵夠換時一起說明", async ({ page }) => {
  await page.goto(`/rewards/${latte}`);
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  await expect(page.getByRole("button", { name: "確認兌換" })).toHaveCount(0);
  await expect(page.getByText("先領生日禮、完成簽到可得 70 點，就能換這項商品。")).toBeVisible();
  await page.getByRole("link", { name: "還差 40 點，去賺點數" }).click();
  await expect(page.getByRole("heading", { name: "U 問卷", exact: true })).toBeVisible();
});

test("首頁可以找到品牌目錄與點數紀錄，票券頁也看得到點數", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "品牌目錄" }).click();
  await expect(page.getByRole("heading", { name: "品牌目錄" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: "點數紀錄" }).click();
  await expect(page.getByRole("heading", { name: "點數", exact: true })).toBeVisible();
  await page.goto("/tickets");
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  await page.getByRole("link", { name: "點數紀錄" }).click();
  await expect(page.getByRole("heading", { name: "點數", exact: true })).toBeVisible();
});

test("未使用的票券在我的票券清單按核銷，直接展開 QR code", async ({ page, request }) => {
  await act(request, coffeeSurvey, ["submit", "approve-and-publish"]);
  await page.goto(`/tasks/${coffeeSurvey}`);
  await page.getByRole("group", { name: "你想試喝季節新品嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對季節新品有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();
  await page.goto(`/rewards/${latte}`);
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByText("兌換成功")).toBeVisible();

  await page.goto("/tickets");
  await page.getByRole("link", { name: "核銷", exact: true }).click();
  await expect(page.getByRole("img", { name: /的 QR code$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "確認核銷" })).toBeVisible();
});

test("首頁沒有精選活動時說明原因並指向點鑽管理端；篩選類別時改用中性說明", async ({ page, request }) => {
  // 先下架會員首頁上所有首頁精選的活動，才看得到空的首頁；不寫死活動，示範資料增減時不必改這裡
  const home = await (await request.get("/api/member/home")).json() as { campaigns: { id: string; placement: string }[] };
  const featured = home.campaigns.filter((c) => c.placement === "home-featured").map((c) => c.id);
  expect(featured.length).toBeGreaterThan(0);
  for (const id of featured) {
    const res = await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action: "take-down", reason: "測試空的首頁" } });
    expect(res.ok()).toBe(true);
  }
  await page.goto("/");
  await expect(page.getByRole("main").getByText("點鑽人員核准並發布活動後")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "點鑽管理端" })).toHaveAttribute("href", "/admin");
  await page.getByRole("button", { name: "烘焙甜點" }).click();
  await expect(page.getByRole("main").getByText("這個類別目前沒有精選活動。")).toBeVisible();
});

test("推薦區已出現的任務，不在精選與更多任務重複列出，也不會漏掉任務", async ({ page, request }) => {
  await act(request, coffeeSurvey, ["submit", "approve-and-publish"]);
  await act(request, coffeePurchase, ["submit", "approve-and-publish"]);
  // 選咖啡興趣，讓咖啡任務一定被推薦
  expect((await request.put("/api/member/interests", { data: { categoryIds: ["coffee"] } })).ok()).toBe(true);
  await page.goto("/surveys");
  await expect(page.getByTestId(`recommendation-${coffeeSurvey}`)).toBeVisible();
  // 每個任務在頁面上剛好出現一次
  const brands = ["sunnytea", "haoshi", "dailypick"];
  for (const [path, ids] of [
    ["/surveys", [coffeeSurvey, bakery, ...brands.map((b) => `campaign-${b}-survey`)]],
    ["/tasks", [coffeePurchase, "campaign-wheatfield-purchase", ...brands.map((b) => `campaign-${b}-purchase`)]],
  ] as const) {
    await page.goto(path);
    await expect(page.getByTestId(/^recommendation-/)).toHaveCount(3);
    for (const id of ids) await expect(page.getByTestId(new RegExp(`^(campaign|recommendation)-${id}$`)), id).toHaveCount(1);
  }
  // 咖啡指定消費的版位是列表置頂：已經推薦就不在精選重複
  await expect(page.getByTestId(`recommendation-${coffeePurchase}`)).toBeVisible();
  await expect(page.getByTestId(`campaign-${coffeePurchase}`)).toHaveCount(0);
});

test("手機寬度下，首頁類別排成一列、可以滑到最後一個；興趣選項都完整顯示", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "生活零售" })).toBeVisible();
  const chips = page.getByRole("group", { name: "品牌類別" }).getByRole("button");
  const boxes = await Promise.all((await chips.all()).map(async (c) => (await c.boundingBox())!));
  expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "生活零售" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "生活零售" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.goto("/me");
  await page.getByRole("button", { name: /感興趣的類別/ }).click();
  await expect(page.getByLabel("生活零售", { exact: true })).toBeVisible();
  await expectInsideViewport(page, page.getByRole("group", { name: "選擇你有興趣的類別" }).locator("label"));
});

test("草稿頁不顯示問卷與發點紀錄，發布後才出現", async ({ page, request }) => {
  await page.goto(`/admin/campaigns/${coffeeSurvey}`);
  await expect(page.getByRole("heading", { name: "活動紀錄" })).toBeVisible();
  for (const name of ["問卷摘要", "任務驗證紀錄"]) await expect(page.getByRole("heading", { name })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "參與概況" })).toHaveCount(0);
  await expect(page.getByText(/最近 10 筆/)).toHaveCount(0);
  await act(request, coffeeSurvey, ["submit", "approve-and-publish"]);
  await page.reload();
  for (const name of ["問卷摘要", "任務驗證紀錄"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("region", { name: "參與概況" })).toBeVisible();
  await expect(page.getByRole("button", { name: /最近 10 筆任務驗證與發點紀錄/ })).toBeVisible();
});

test("退回時才要求填原因；活動紀錄標明是實際時間", async ({ page, request }) => {
  await act(request, coffeeSurvey, ["submit"]);
  await page.goto(`/admin/campaigns/${coffeeSurvey}`);
  await expect(page.getByRole("button", { name: "核准並發布" })).toBeVisible();
  await expect(page.getByLabel(/原因/)).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "時間（實際時間）" })).toBeVisible();

  await page.getByRole("button", { name: "退回", exact: true }).click();
  const confirm = page.getByRole("button", { name: "確認退回" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel("退回原因", { exact: true }).fill("文案需要寫出試喝日期");
  await confirm.click();
  await expect(page.getByText("退回原因：文案需要寫出試喝日期")).toBeVisible();
  await expect(page.getByLabel("退回原因", { exact: true })).toHaveCount(0);
});

test("手機寬度下，管理端狀態標籤不會被拆成一字一行", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/admin");
  const badge = page.getByRole("table").getByText("草稿", { exact: true }).first();
  const box = await badge.boundingBox();
  expect(box!.height).toBeLessThan(30);
});

test("AI 草稿表單把開始日、結束日、預算放在同一排", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/campaigns/generate");
  const tops = await Promise.all(["開始日", "結束日", "預算（點）"].map(async (label) =>
    (await page.getByLabel(label, { exact: true }).boundingBox())!.y));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
});
