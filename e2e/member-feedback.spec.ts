import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { evidence } from "./evidence";

/* 會員端回饋：任務清單隱藏已完成任務、已完成頁、任務卡片可點、商城卡片直接兌換、門市導航。 */

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

const purchase = "campaign-haoshi-purchase";
const survey = "campaign-sunnytea-survey";

async function completeTasks(page: Page) {
  await page.goto(`/tasks/${purchase}`);
  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 40 點" })).toBeVisible();
  await page.goto(`/tasks/${survey}`);
  await page.getByRole("group", { name: "你想喝到冬季限定的桂圓紅棗茶嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對甜度、溫度或配料有什麼建議？").fill("希望口味淡一點");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();
}

test("點任務卡片會進入任務；完成的任務移到「已完成」頁，最近完成的在前", async ({ page }) => {
  await page.goto("/tasks");
  // 任務可能在推薦區或下方清單，但只會出現一次
  const card = page.getByTestId(new RegExp(`^(campaign|recommendation)-${purchase}$`));
  await expect(card.getByRole("heading", { name: "好食堂午餐" })).toBeVisible();
  await card.getByText("好食堂午餐").click({ force: true });
  await expect(page.getByRole("heading", { level: 1, name: "好食堂午餐" })).toBeVisible();

  await completeTasks(page);
  await page.goto("/tasks");
  await expect(page.getByTestId(/^(campaign|recommendation)-campaign-sunnytea-purchase$/)).toBeVisible();
  await expect(page.getByTestId(`campaign-${purchase}`)).toHaveCount(0);
  await expect(page.getByTestId(`recommendation-${purchase}`)).toHaveCount(0);
  await page.goto("/surveys");
  await expect(page.getByTestId(/^(campaign|recommendation)-campaign-wheatfield-demo$/)).toBeVisible();
  await expect(page.getByTestId(`campaign-${survey}`)).toHaveCount(0);
  await expect(page.getByTestId(`recommendation-${survey}`)).toHaveCount(0);
  await page.screenshot({ path: evidence("member-feedback/1-task-center.png"), fullPage: true });

  await page.getByRole("link", { name: "個人", exact: true }).click();
  await page.getByRole("link", { name: "已完成的任務" }).click();
  await expect(page).toHaveURL(/\/tasks\/completed$/);
  await expect(page.getByRole("heading", { level: 1, name: "已完成的任務" })).toBeVisible();
  // 等清單載入完再讀順序
  await expect(page.getByTestId(/^completed-/)).toHaveCount(2);
  const order = await page.getByTestId(/^completed-/).evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
  expect(order).toEqual([`completed-${survey}`, `completed-${purchase}`]);
  await expect(page.getByTestId(`completed-${survey}`)).toContainText("+30 點");
  await expect(page.getByTestId(`completed-${survey}`)).toContainText(/完成於 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
  await page.screenshot({ path: evidence("member-feedback/2-completed.png"), fullPage: true });
});

test("商城的卡片可以直接兌換：點數不足時停用，確認後扣點並可查看票券", async ({ page }) => {
  await page.goto("/rewards");
  const card = page.getByTestId("redemption-redemption-sunnytea-milktea");
  await expect(card.getByRole("button", { name: "兌換" })).toBeDisabled();
  await expect(card).toContainText("還差 30 點");

  await completeTasks(page);
  await page.goto("/rewards");
  await expect(page.getByText("點數餘額 70 點")).toBeVisible();
  await card.getByRole("button", { name: "兌換" }).click();
  await expect(card).toContainText("確定用 30 點兌換？");
  await card.getByRole("button", { name: "確認兌換" }).click();
  await expect(card.getByRole("status").filter({ hasText: "兌換成功，已扣除 30 點" })).toBeVisible();
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();
  await page.screenshot({ path: evidence("member-feedback/3-catalog-redeemed.png"), fullPage: true });
  await card.getByRole("link", { name: "查看票券" }).click();
  await expect(page.getByText("未使用", { exact: true })).toBeVisible();

  // 取消不會扣點
  await page.goto("/rewards");
  const cup = page.getByTestId("redemption-redemption-dailypick-cup");
  await expect(cup.getByRole("button", { name: "兌換" })).toBeDisabled();
  const bean = page.getByTestId("redemption-redemption-cloudbean-latte");
  await bean.getByRole("button", { name: "兌換" }).click();
  await bean.getByRole("button", { name: "取消" }).click();
  await expect(bean.getByRole("button", { name: "兌換" })).toBeEnabled();
  await expect(page.getByText("點數餘額 40 點")).toBeVisible();
});

test("門市頁的地址旁有 Google 地圖導航按鈕", async ({ page }) => {
  await page.goto("/stores/store-haoshi-neihu");
  const nav = page.getByRole("link", { name: "Google 地圖導航" });
  await expect(nav).toHaveAttribute("href",
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("台北市內湖區內湖路一段 300 號")}`);
  await expect(nav).toHaveAttribute("target", "_blank");
  await page.screenshot({ path: evidence("member-feedback/4-store-navigation.png"), fullPage: true });
});

test("商城卡片兌換時所需點數已變更：顯示原因與新點數，再確認一次即可用新點數兌換", async ({ page }) => {
  await completeTasks(page);
  await page.goto("/rewards");
  const card = page.getByTestId("redemption-redemption-sunnytea-milktea");
  await expect(card).toContainText("30 點");
  // 會員打開商城後，所需點數從 30 改成 35（直接改示範資料庫，模擬品牌調整）
  execFileSync(process.execPath, ["-e",
    "const D=require('better-sqlite3');new D('data/e2e.db').prepare(\"UPDATE redemption_items SET point_cost=35 WHERE id='redemption-sunnytea-milktea'\").run()"]);
  await card.getByRole("button", { name: "兌換" }).click();
  await card.getByRole("button", { name: "確認兌換" }).click();
  await expect(card.getByRole("alert")).toContainText("所需點數已變更");
  await expect(card.getByText("35 點", { exact: true })).toBeVisible();
  // 對話框還開著，直接用新點數再確認一次
  await expect(card).toContainText("確定用 35 點兌換？");
  await card.getByRole("button", { name: "確認兌換" }).click();
  await expect(card.getByRole("status").filter({ hasText: "兌換成功，已扣除 35 點" })).toBeVisible();
  await expect(page.getByText("點數餘額 35 點")).toBeVisible();
});
