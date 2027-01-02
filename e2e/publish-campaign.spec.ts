import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { logInAs } from "./admin";
import { evidence } from "./evidence";
import { fact } from "./facts";

test("活動核准並發布後，會員首頁才看得到，並可前往品牌與門市頁", async ({ page }) => {
  // 點鑽人員建立草稿
  await logInAs(page, "ep01");
  await page.goto("/admin");
  await page.getByRole("link", { name: "新增活動" }).click();
  await page.getByLabel("活動名稱", { exact: true }).fill("冬季新品問卷");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("雲豆咖啡 信義店", { exact: true }).check();
  await page.getByLabel("任務模板", { exact: true }).selectOption({ label: "品牌問卷" });
  await page.getByLabel("選擇題 1 的題目", { exact: true }).fill("你想試喝冬季新品嗎？");
  await page.getByRole("button", { name: "新增選擇題" }).click();
  await page.getByLabel("選擇題 2 的題目", { exact: true }).fill("你多常喝咖啡？");
  await page.getByLabel(/^選擇題 2 的選項/).fill("每天\n偶爾\n很少");
  await page.getByLabel("活動文案", { exact: true }).fill("完成問卷送 50 點");
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-20");
  await page.getByLabel("結束日", { exact: true }).fill("2027-01-31");
  // 版位只剩選填的列表置頂，不再有首頁精選（ADR 0038）
  const placement = page.getByLabel("版位（選填）", { exact: true });
  await expect(placement.getByRole("option")).toHaveText(["不指定", "列表置頂"]);
  await placement.selectOption({ label: "列表置頂" });
  await page.getByLabel("獎勵點數", { exact: true }).fill("50");
  await page.getByLabel("名額", { exact: true }).fill("100");
  await page.getByLabel("預算（點）", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "建立草稿", exact: true }).click();
  await expect(page.getByText("草稿", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("已通過所有審核規則。")).toBeVisible();

  const campaignUrl = page.url();

  // 草稿時會員首頁看不到
  await page.goto("/");
  const earn = page.getByRole("region", { name: "立即累點" });
  await expect(earn.getByRole("link", { name: "日日選物環保習慣" })).toBeVisible();
  await expect(page.getByText("冬季新品問卷")).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-01/1-member-home-before-publish.png"), fullPage: true });

  // 核准並發布
  await logInAs(page, "mb01");
  await page.goto(campaignUrl);
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("已發布", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "核准並發布" })).toBeVisible();
  // 不能修改時，任務內容仍列出每題的選項
  await expect(fact(page, "選擇題")).toContainText("你想試喝冬季新品嗎？（選項：我會想試試看／我想再了解／目前沒有興趣）");
  await expect(fact(page, "選擇題")).toContainText("你多常喝咖啡？（選項：每天／偶爾／很少）");
  await page.screenshot({ path: evidence("mvp-01/2-admin-published.png"), fullPage: true });

  // 會員首頁的立即累點出現活動
  await page.goto("/");
  const row = earn.getByRole("listitem").filter({ hasText: "冬季新品問卷" });
  await expect(row).toContainText("+50 點");
  await page.screenshot({ path: evidence("mvp-01/3-member-home-after-publish.png"), fullPage: true });

  // 前往品牌頁與門市頁
  // 一列只有一個連結，點了進入任務；品牌與門市在任務頁
  await expect(row.getByRole("link")).toHaveCount(1);
  await row.getByRole("link").click();
  await expect(page.getByRole("group", { name: "你多常喝咖啡？" }).getByRole("radio")).toHaveCount(3);
  await fact(page, "品牌").getByRole("link", { name: "雲豆咖啡", exact: true }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡" })).toBeVisible();
  await expect(page.getByText("咖啡", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/4-brand-page.png"), fullPage: true });
  const storesSection = page.locator("section", { has: page.getByRole("heading", { name: "門市" }) });
  await storesSection.getByRole("link", { name: /雲豆咖啡 信義店/ }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
  await expect(page.getByText("台北市信義區松仁路 100 號")).toBeVisible();
  await expect(page.getByText("營業中")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/5-store-page.png"), fullPage: true });

  // 也可以從任務頁的適用門市直接前往門市頁
  await page.goto("/");
  await row.getByRole("link").click();
  await fact(page, "適用門市").getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
});

test("超出預算的活動核准並發布時被擋下並列出原因", async ({ page }) => {
  await logInAs(page, "ep01");
  await page.goto("/admin");
  await page.getByRole("link", { name: "新增活動" }).click();
  await page.getByLabel("活動名稱", { exact: true }).fill("超支測試活動");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("雲豆咖啡 大安店", { exact: true }).check();
  await page.getByLabel("任務模板", { exact: true }).selectOption({ label: "品牌問卷" });
  await page.getByLabel("選擇題 1 的題目", { exact: true }).fill("你想試喝本季新品嗎？");
  await page.getByLabel("活動文案", { exact: true }).fill("測試");
  await page.getByLabel("開始日", { exact: true }).fill("2026-12-20");
  await page.getByLabel("結束日", { exact: true }).fill("2027-01-10");
  await page.getByLabel("版位（選填）", { exact: true }).selectOption({ label: "列表置頂" });
  await page.getByLabel("獎勵點數", { exact: true }).fill("100");
  await page.getByLabel("名額", { exact: true }).fill("100");
  await page.getByLabel("預算（點）", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "建立草稿", exact: true }).click();
  await expect(page.getByText("獎勵 × 名額共 10000 點，超過預算 5000 點")).toBeVisible();
  await logInAs(page, "mb01");
  await page.reload();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByRole("alert")).toContainText("未通過審核規則");
  await expect(page.getByText("草稿", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: evidence("mvp-01/6-approve-blocked-over-budget.png"), fullPage: true });

  await page.goto("/surveys");
  await expect(page.getByRole("heading", { level: 1, name: "U 問卷" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("超支測試活動")).toHaveCount(0);
});

test("沒有勾選適用門市時，儲存後套用所有門市；取消全部勾選再儲存也一樣", async ({ page }) => {
  await page.goto("/admin/campaigns/new");
  await page.getByLabel("活動名稱", { exact: true }).fill("全門市活動");
  await page.getByLabel("品牌", { exact: true }).selectOption({ label: "雲豆咖啡" });
  const stores = ["雲豆咖啡 信義店", "雲豆咖啡 大安店"].map((name) => page.getByLabel(name, { exact: true }));
  await expect(page.getByText("沒有勾選時，所有門市都適用。")).toBeVisible();
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page.getByRole("region", { name: "狀態與審核" })).toBeVisible();
  for (const store of stores) await expect(store).toBeChecked();
  for (const store of stores) await store.uncheck();
  await page.getByLabel("活動文案", { exact: true }).fill("歡迎參加");
  await page.getByRole("button", { name: "儲存修改" }).click();
  await expect(page.getByText("已儲存")).toBeVisible();
  for (const store of stores) await expect(store).toBeChecked();
});
