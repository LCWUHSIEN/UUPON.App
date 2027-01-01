import { execFileSync } from "node:child_process";
import { expect, test } from "./test";
import { evidence } from "./evidence";

/* 示範商家（飲料、餐飲、生活零售、美妝、汽車）：會員一進首頁就有活動，可以累點再兌換這些品牌的票券。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("問卷清單有其他品牌的活動；完成問卷與指定消費累點，再兌換手搖飲券", async ({ page }) => {
  await page.goto("/surveys");
  await expect(page.getByText("晴茶飲冬季新口味")).toBeVisible();
  await expect(page.getByText("日日選物環保習慣")).toBeVisible();
  await page.screenshot({ path: evidence("demo-merchants/1-home.png"), fullPage: true });

  await page.goto("/tasks/campaign-sunnytea-survey");
  await page.getByRole("group", { name: "你想喝到冬季限定的桂圓紅棗茶嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對甜度、溫度或配料有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();

  await page.goto("/tasks/campaign-haoshi-purchase");
  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 40 點" })).toBeVisible();
  await page.screenshot({ path: evidence("demo-merchants/2-purchase-points.png"), fullPage: true });

  await page.getByRole("link", { name: "商城", exact: true }).click();
  await page.getByRole("link", { name: "晴茶飲珍珠奶茶兌換券" }).click();
  await expect(page.getByText("點數餘額 70 點")).toBeVisible();
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();

  await page.getByRole("link", { name: "個人", exact: true }).click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await expect(page.getByRole("link", { name: "晴茶飲珍珠奶茶兌換券" })).toHaveCount(1);
  await page.screenshot({ path: evidence("demo-merchants/3-tickets.png"), fullPage: true });
});

for (const { id, category, brand, survey, item, questions } of [
  { id: "muhe", category: "美妝", brand: "沐禾日常", survey: "沐禾日常保養習慣", item: "沐禾日常保濕身體乳",
    questions: ["你洗完臉後通常會擦幾樣保養品？", "你挑保養品時最在意什麼？"] },
  { id: "huantu", category: "汽車", brand: "緩途車坊", survey: "緩途車坊洗車習慣", item: "緩途車坊手工洗車兌換券",
    questions: ["你多久洗一次車？", "你通常怎麼洗車？"] },
]) {
  test(`${category}：U 問卷、品牌目錄與商城都篩選得到${brand}，品牌頁標明僅供展示`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/surveys");
    await page.getByLabel("品牌類別", { exact: true }).selectOption({ label: category });
    const cards = page.getByRole("region", { name: "問卷清單" }).getByTestId(/^campaign-/);
    await expect(cards.getByRole("heading")).toHaveText([survey]);
    await expect.poll(() => cards.locator(".ui-photo").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100);
    await page.screenshot({ path: evidence(`demo-merchants/${id}-1-surveys.png`) });
    await cards.getByRole("link").first().click();
    for (const name of questions) await expect(page.getByRole("group", { name })).toBeVisible();
    await page.screenshot({ path: evidence(`demo-merchants/${id}-2-survey.png`), fullPage: true });

    await page.goto("/brands");
    await page.getByRole("button", { name: category, exact: true }).click();
    await page.getByRole("link", { name: brand }).click();
    await expect(page.getByText(/虛構.*僅供展示/)).toBeVisible();
    await page.screenshot({ path: evidence(`demo-merchants/${id}-3-brand.png`), fullPage: true });

    await page.goto("/rewards");
    await page.getByRole("group", { name: "商品類別" }).getByRole("button", { name: category, exact: true }).click();
    await expect(page.getByTestId(/^redemption-/)).toHaveCount(1);
    await expect(page.getByTestId(`redemption-redemption-${id}-${id === "muhe" ? "lotion" : "wash"}`).getByRole("link", { name: item }).first()).toBeVisible();
    await page.screenshot({ path: evidence(`demo-merchants/${id}-4-mall.png`) });
  });
}

test("管理端的品牌類別可以選美妝與汽車，也列出兩個新品牌", async ({ page }) => {
  await page.goto("/admin/catalog");
  await expect(page.getByText("沐禾日常", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("緩途車坊", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "編輯 沐禾日常" }).click();
  await expect(page.getByLabel("品牌類別").locator("option:checked")).toHaveText("美妝");
  for (const category of ["美妝", "汽車"]) await expect(page.getByLabel("品牌類別").locator("option", { hasText: category })).toHaveCount(1);
});
