import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";


async function setOperator(page: Page, name: string, role: "點鑽人員" | "審核者") {
  await page.getByLabel("操作者", { exact: true }).fill(name);
  await page.getByLabel("角色", { exact: true }).selectOption({ label: role });
}

test("活動核准並發布後，會員首頁才看得到，並可前往品牌與門市頁", async ({ page }) => {
  // 點鑽人員建立草稿
  await page.goto("/admin");
  await setOperator(page, "小美", "點鑽人員");
  await page.getByRole("link", { name: "新增活動" }).click();
  await page.getByLabel("活動名稱", { exact: true }).fill("冬季新品問卷");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("雲豆咖啡 信義店", { exact: true }).check();
  await page.getByLabel("任務模板", { exact: true }).selectOption({ label: "品牌問卷" });
  await page.getByLabel("選擇題（一行一題；選擇題與開放式題目合計最多 10 題）", { exact: true }).fill("你想試喝冬季新品嗎？\n你想試喝新配方咖啡嗎？");
  await page.getByLabel("活動文案", { exact: true }).fill("完成問卷送 50 點");
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-20");
  await page.getByLabel("結束日", { exact: true }).fill("2027-01-31");
  await page.getByLabel("版位", { exact: true }).selectOption({ label: "首頁精選" });
  await page.getByLabel("獎勵點數", { exact: true }).fill("50");
  await page.getByLabel("名額", { exact: true }).fill("100");
  await page.getByLabel("預算（點）", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page.getByText("草稿", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("已通過所有審核規則。")).toBeVisible();

  await page.getByRole("button", { name: "送審" }).click();
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  const campaignUrl = page.url();

  // 待審核時會員首頁看不到
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "首頁精選" })).toBeVisible();
  await expect(page.getByText("冬季新品問卷")).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-01/1-member-home-before-publish.png"), fullPage: true });

  // 審核者核准並發布
  await page.goto(campaignUrl);
  await setOperator(page, "阿明", "審核者");
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("已發布", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "核准並發布" })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/2-admin-published.png"), fullPage: true });

  // 會員首頁的首頁精選出現活動
  await page.goto("/");
  const featured = page.locator("section", { has: page.getByRole("heading", { name: "首頁精選" }) });
  await expect(featured.getByText("冬季新品問卷")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/3-member-home-after-publish.png"), fullPage: true });

  // 前往品牌頁與門市頁
  // 活動標題不是連結，從卡片上的品牌名稱前往品牌頁
  await featured.getByTestId(/^campaign-/).filter({ hasText: "冬季新品問卷" }).getByRole("link", { name: "雲豆咖啡", exact: true }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡" })).toBeVisible();
  await expect(page.getByText("咖啡", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/4-brand-page.png"), fullPage: true });
  const storesSection = page.locator("section", { has: page.getByRole("heading", { name: "門市" }) });
  await storesSection.getByRole("link", { name: /雲豆咖啡 信義店/ }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
  await expect(page.getByText("台北市信義區松仁路 100 號")).toBeVisible();
  await expect(page.getByText("營業中")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/5-store-page.png"), fullPage: true });

  // 也可以從活動卡的適用門市直接前往門市頁
  await page.goto("/");
  await featured.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
});

test("超出預算的活動核准並發布時被擋下並列出原因", async ({ page }) => {
  await page.goto("/admin");
  await setOperator(page, "小美", "點鑽人員");
  await page.getByRole("link", { name: "新增活動" }).click();
  await page.getByLabel("活動名稱", { exact: true }).fill("超支測試活動");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("雲豆咖啡 大安店", { exact: true }).check();
  await page.getByLabel("任務模板", { exact: true }).selectOption({ label: "品牌問卷" });
  await page.getByLabel("選擇題（一行一題；選擇題與開放式題目合計最多 10 題）", { exact: true }).fill("你想試喝本季新品嗎？");
  await page.getByLabel("活動文案", { exact: true }).fill("測試");
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-20");
  await page.getByLabel("結束日", { exact: true }).fill("2027-01-10");
  await page.getByLabel("版位", { exact: true }).selectOption({ label: "任務中心置頂" });
  await page.getByLabel("獎勵點數", { exact: true }).fill("100");
  await page.getByLabel("名額", { exact: true }).fill("100");
  await page.getByLabel("預算（點）", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page.getByText("獎勵 × 名額共 10000 點，超過預算 5000 點")).toBeVisible();
  await page.getByRole("button", { name: "送審" }).click();

  await setOperator(page, "阿明", "審核者");
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByRole("alert")).toContainText("未通過審核規則");
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/6-approve-blocked-over-budget.png"), fullPage: true });

  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "任務中心置頂" })).toBeVisible();
  await expect(page.getByText("超支測試活動")).toHaveCount(0);
});
