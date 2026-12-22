import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidence } from "./evidence";

const bakery = "campaign-wheatfield-demo";
const coffeeSurvey = "campaign-cloudbean-survey";
const coffeePurchase = "campaign-cloudbean-purchase";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用；重建時也會清掉興趣並關閉「模擬 AI 失敗」。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function publishCoffeeTasks(request: APIRequestContext) {
  for (const id of [coffeeSurvey, coffeePurchase]) {
    for (const action of ["submit", "approve-and-publish"]) {
      expect((await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action } })).ok()).toBe(true);
    }
  }
}

const recommendedOrder = async (page: Page) =>
  (await page.getByTestId(/^recommendation-/).evaluateAll((els) => els.map((el) => el.getAttribute("data-testid"))))
    .map((id) => id?.replace("recommendation-", ""));
/** 只看咖啡與烘焙這幾個任務的相對順序；示範資料另有其他類別的任務 */
const watchedOrder = async (page: Page) =>
  (await recommendedOrder(page)).filter((id) => [bakery, coffeePurchase, coffeeSurvey].includes(id ?? ""));

test("選擇咖啡興趣後，合格的咖啡任務排在烘焙任務前面，並可查看資格、條件與獎勵", async ({ page, request }) => {
  await publishCoffeeTasks(request);
  await page.goto("/surveys");
  await expect(page.getByText("目前為模擬 AI（規則對照），只驗證操作流程")).toBeVisible();
  await expect(page.getByTestId(`recommendation-${bakery}`)).toBeVisible();
  expect(await watchedOrder(page)).toEqual([bakery, coffeeSurvey]);
  await page.screenshot({ path: evidence("mvp-08/1-before-interests.png"), fullPage: true });

  await page.getByRole("checkbox", { name: "咖啡", exact: true }).check();
  await page.getByRole("button", { name: "儲存興趣" }).click();
  await expect(page.getByTestId(`recommendation-${coffeeSurvey}`)).toContainText("符合你的興趣");
  expect(await watchedOrder(page)).toEqual([coffeeSurvey, bakery]);
  expect((await recommendedOrder(page))[0]).toBe(coffeeSurvey);

  // 活動頁用同一份推薦排序，只顯示問卷以外的任務
  await page.goto("/tasks");
  await expect(page.getByTestId(`recommendation-${coffeePurchase}`)).toContainText("符合你的興趣");
  expect((await recommendedOrder(page))[0]).toBe(coffeePurchase);

  const purchase = page.getByTestId(`recommendation-${coffeePurchase}`);
  await expect(purchase).toContainText("資格：可參與");
  await expect(purchase).toContainText("條件：在適用門市消費滿 NT$150");
  await expect(purchase).toContainText("+30 點");
  await page.screenshot({ path: evidence("mvp-08/2-coffee-first.png"), fullPage: true });

  await purchase.getByRole("link", { name: "查看任務" }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/${coffeePurchase}$`));
  await expect(page.getByRole("heading", { level: 1, name: "雲豆咖啡指定消費任務" })).toBeVisible();
});

test("推薦失敗時提示，活動與 U 問卷仍可瀏覽完整的一般任務清單", async ({ page, request }) => {
  expect((await request.put("/api/settings/ai-failure", { data: { enabled: true } })).ok()).toBe(true);
  await page.goto("/surveys");
  await expect(page.getByText("推薦暫時無法提供，以下為一般任務清單。")).toBeVisible();
  await expect(page.getByTestId(/^recommendation-/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "列表置頂" })).toBeVisible();
  for (const id of [bakery, "campaign-sunnytea-survey", "campaign-haoshi-survey", "campaign-dailypick-survey"]) {
    await expect(page.getByTestId(`campaign-${id}`)).toBeVisible();
  }
  await page.screenshot({ path: evidence("mvp-08/3-recommendation-failed.png"), fullPage: true });

  await page.goto("/tasks");
  await expect(page.getByText("推薦暫時無法提供，以下為一般任務清單。")).toBeVisible();
  for (const brand of ["wheatfield", "sunnytea", "haoshi", "dailypick"]) {
    await expect(page.getByTestId(`campaign-campaign-${brand}-purchase`)).toBeVisible();
  }
});
