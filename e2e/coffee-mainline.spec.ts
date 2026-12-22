import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

// #12 咖啡品牌主線：企業評估者用同一個虛構品牌（雲豆咖啡）走完會員端與點鑽管理端。
// 全程從畫面操作，不直接呼叫 API；每一步的截圖寫到 mvp-12/，作為交付證據。

const survey = "campaign-cloudbean-survey";
const purchase = "campaign-cloudbean-purchase";
const voucher = "雲豆咖啡燕麥拿鐵兌換券";
const openQuestion = "你對季節新品有什麼建議？";
const bakery = "campaign-wheatfield-demo";
const posUnderMinSpend = "demo-pos-100";
const posQualified = "demo-pos-180";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function setOperator(page: Page, name: string, role: "點鑽人員" | "審核者") {
  await page.getByLabel("操作者", { exact: true }).fill(name);
  await page.getByLabel("角色", { exact: true }).selectOption({ label: role });
}

async function submitAndPublish(page: Page, id: string) {
  await page.goto(`/admin/campaigns/${id}`);
  await setOperator(page, "小美", "點鑽人員");
  await page.getByRole("button", { name: "送審" }).click();
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  await setOperator(page, "阿明", "審核者");
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText(/^已發布/).first()).toBeVisible();
}

/** 會員端下方導覽列的項目（內文也可能有同名連結） */
const memberTab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link", { name, exact: true });

const expectBalance = (page: Page, points: number) => expect(page.getByText(`點數餘額 ${points} 點`).first()).toBeVisible();

test("咖啡品牌主線：草稿、核准並發布、推薦、問卷累點、兌券、從票券找門市、核銷、指定消費、摘要與管理端紀錄", async ({ page }) => {
  // 1. 草稿：示範資料的雲豆咖啡活動都還是草稿，會員端看不到（首頁只有其他品牌已發布的活動）
  await page.goto("/");
  await expect(page.getByText("晴茶飲冬季新口味")).toBeVisible();
  await expect(page.getByText("雲豆咖啡新品")).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "雲豆咖啡新品" })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/01-admin-drafts.png"), fullPage: true });

  // 點鑽人員在草稿加一題開放式題目，之後摘要才有文字可歸納
  await page.goto(`/admin/campaigns/${survey}`);
  await setOperator(page, "小美", "點鑽人員");
  await page.getByLabel("開放式題目（一行一題，會員自由填寫，每題最多 200 字，可留空）", { exact: true }).fill(openQuestion);
  await page.getByRole("button", { name: "儲存修改" }).click();
  await expect(page.getByText("已儲存")).toBeVisible();

  // 2. 送審、核准並發布：點鑽人員送審，審核者核准並發布
  await submitAndPublish(page, survey);
  // 活動紀錄依序記下修改、送審、核准並發布
  await expect(page.getByRole("heading", { name: "活動紀錄" })).toBeVisible();
  for (const [actor, action] of [["小美", "修改"], ["小美", "送審"], ["阿明", "核准並發布"]]) {
    await expect(page.getByRole("row", { name: new RegExp(`${actor} ${action}`) })).toBeVisible();
  }
  await page.screenshot({ path: evidence("mvp-12/02-admin-published.png"), fullPage: true });
  await submitAndPublish(page, purchase);

  await page.goto("/");
  const featured = page.locator("section", { has: page.getByRole("heading", { name: "首頁精選" }) });
  await expect(featured.getByText("雲豆咖啡新品")).toBeVisible();
  await expectBalance(page, 0);
  await page.screenshot({ path: evidence("mvp-12/03-member-home.png"), fullPage: true });

  // 3. 任務推薦：選咖啡興趣後，推薦只列咖啡問卷
  await memberTab(page, "U 問卷").click();
  await page.getByRole("checkbox", { name: "咖啡", exact: true }).check();
  await page.getByRole("button", { name: "儲存興趣" }).click();
  const recommended = page.getByTestId(/^recommendation-/);
  // 推薦只列符合興趣的咖啡問卷，烘焙問卷改列在下方
  await expect(page.getByTestId(`recommendation-${bakery}`)).toHaveCount(0);
  await expect(recommended).toHaveCount(1);
  await expect(page.getByTestId(`campaign-${bakery}`)).toBeVisible();
  const surveyCard = page.getByTestId(`recommendation-${survey}`);
  await expect(surveyCard).toContainText("資格：可參與");
  await expect(surveyCard).toContainText("條件：");
  await expect(surveyCard).toContainText("+50 點");
  await page.screenshot({ path: evidence("mvp-12/04-recommendations.png"), fullPage: true });

  // 4. 問卷累點：完成問卷取得 50 點
  await surveyCard.getByRole("link", { name: "品牌問卷：雲豆咖啡新品" }).click();
  await page.getByLabel("你想試喝季節新品嗎？").selectOption({ label: "我會想試試看" });
  await page.getByLabel(openQuestion).fill("楓糖口味有點太甜，希望可以選半糖。");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();
  await expectBalance(page, 50);
  await page.screenshot({ path: evidence("mvp-12/05-survey-points.png"), fullPage: true });

  // 5. 兌券：扣 40 點並建立票券
  await memberTab(page, "商城").click();
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await expectBalance(page, 10);
  await page.screenshot({ path: evidence("mvp-12/06-redeemed.png"), fullPage: true });

  // 6. 找門市：我的票券 → 票券 → 適用門市，看到營業狀態、地址與地圖導航
  await memberTab(page, "個人").click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await page.screenshot({ path: evidence("mvp-12/07-my-tickets.png"), fullPage: true });
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
  await expect(page.getByText("營業中")).toBeVisible();
  await expect(page.getByText("台北市信義區松仁路 100 號")).toBeVisible();
  await expect(page.getByRole("link", { name: "Google 地圖導航" })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/08-store-page.png"), fullPage: true });

  // 7. 模擬核銷：從票券前往門市核銷，在適用門市完成一次核銷
  await memberTab(page, "個人").click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await page.getByRole("link", { name: voucher }).click();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "前往門市核銷（展示）" }).click();
  await page.getByLabel("本門市").selectOption({ label: "雲豆咖啡 信義店" });
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功" })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/09-store-redeemed.png"), fullPage: true });
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("alert")).toContainText("已使用");

  // 8. 指定消費：模擬 POS 交易未達門檻不發點，合格交易發 30 點
  await memberTab(page, "活動").click();
  await page.getByTestId(`recommendation-${purchase}`).getByRole("link", { name: "指定消費：雲豆咖啡門市消費" }).click();
  const transactions = page.getByLabel("選擇交易");
  await transactions.selectOption(posUnderMinSpend);
  await page.getByRole("button", { name: "驗證消費" }).click();
  await expect(page.getByRole("alert")).toContainText("交易金額未達最低消費門檻");
  await expectBalance(page, 10);
  await transactions.selectOption(posQualified);
  await page.getByRole("button", { name: "驗證消費" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();
  await expectBalance(page, 40);
  await page.screenshot({ path: evidence("mvp-12/10-purchase-points.png"), fullPage: true });

  // 9. 摘要與管理端紀錄：同一活動的問卷摘要、任務驗證與發點、兌換與核銷
  await page.goto(`/admin/campaigns/${survey}`);
  const summary = page.getByTestId("survey-summary");
  await expect(summary).toContainText("只驗證操作流程");
  const sweetness = summary.locator("[data-testid^=summary-point-]", { hasText: "甜度偏高" });
  await sweetness.getByRole("button", { name: /查看原文/ }).click();
  await expect(sweetness).toContainText("希望可以選半糖");
  await expect(page.getByTestId("task-grants").getByRole("row", { name: /demo-member.*\+50 點/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/11-admin-summary-records.png"), fullPage: true });

  await page.goto(`/admin/campaigns/${purchase}`);
  const verifications = page.getByTestId("task-verifications");
  await expect(verifications.getByRole("row", { name: /未通過.*交易金額未達最低消費門檻/ })).toBeVisible();
  await expect(verifications.getByRole("row", { name: /demo-member 通過/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/12-admin-purchase-records.png"), fullPage: true });

  await page.goto("/admin/redemptions");
  await expect(page.getByRole("row", { name: /燕麥拿鐵兌換券.*已使用.*雲豆咖啡 信義店/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-12/13-admin-redemptions.png"), fullPage: true });
});
