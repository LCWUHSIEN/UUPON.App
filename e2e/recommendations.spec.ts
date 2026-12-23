import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidence } from "./evidence";

const bakery = "campaign-wheatfield-demo";
const coffeeSurvey = "campaign-cloudbean-survey";
const coffeePurchase = "campaign-cloudbean-purchase";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用；重建時也會清掉興趣與使用紀錄。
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
  await expect(page.getByText("選擇興趣，或完成任務、兌換商品後，會依你的習慣推薦。")).toBeVisible();
  await expect(page.getByTestId(`recommendation-${bakery}`)).toBeVisible();
  expect(await watchedOrder(page)).toEqual([bakery, coffeeSurvey]);
  await page.screenshot({ path: evidence("mvp-08/1-before-interests.png"), fullPage: true });

  await page.getByRole("checkbox", { name: "咖啡", exact: true }).check();
  await page.getByRole("button", { name: "儲存興趣" }).click();
  // 推薦只列符合興趣的問卷，其他的移到下方清單，不會漏掉
  await expect(page.getByTestId(`recommendation-${bakery}`)).toHaveCount(0);
  expect(await recommendedOrder(page)).toEqual([coffeeSurvey]);
  await expect(page.getByTestId(`campaign-${bakery}`)).toBeVisible();
  await expect(page.getByTestId("campaign-campaign-sunnytea-survey")).toBeVisible();
  // 儲存後興趣框收合，標題寫出已選的類別
  await expect(page.getByRole("button", { name: "感興趣的類別：咖啡" })).toHaveAttribute("aria-expanded", "false");

  // 活動頁用同一份推薦排序，只顯示問卷以外的任務
  await page.goto("/tasks");
  await expect(page.getByTestId(`recommendation-${coffeePurchase}`)).toBeVisible();
  expect(await recommendedOrder(page)).toEqual([coffeePurchase]);

  const purchase = page.getByTestId(`recommendation-${coffeePurchase}`);
  await expect(purchase).toContainText("符合你的興趣「咖啡」");
  await expect(purchase).toContainText("資格：可參與");
  await expect(purchase).toContainText("條件：在適用門市消費滿 NT$150");
  await expect(purchase).toContainText("+30 點");
  await page.screenshot({ path: evidence("mvp-08/2-coffee-first.png"), fullPage: true });

  await purchase.getByRole("link", { name: "指定消費：雲豆咖啡門市消費" }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/${coffeePurchase}$`));
  await expect(page.getByRole("heading", { level: 1, name: "雲豆咖啡門市消費" })).toBeVisible();
});

test("沒選興趣時，完成餐飲問卷後，活動推薦改成餐飲任務並寫出原因", async ({ page, request }) => {
  await page.goto("/tasks");
  await expect(page.getByTestId(/^recommendation-/)).toHaveCount(4);
  const answers = [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, text: "想吃咖哩" }];
  expect((await request.post("/api/member/tasks/campaign-haoshi-survey/survey", { data: { answers } })).status()).toBe(201);
  await page.reload();
  await expect(page.getByTestId(/^recommendation-/)).toHaveCount(1);
  await expect(page.getByTestId("recommendation-campaign-haoshi-purchase")).toContainText("你最近有 1 次「餐飲」的紀錄");
  await expect(page.getByTestId("campaign-campaign-dailypick-purchase")).toBeVisible();
});

test("選的類別沒有可參與的任務時，推薦列出全部任務並說明", async ({ page, request }) => {
  // 雲豆咖啡的活動都還是草稿，咖啡類別沒有任務
  const { categories } = await (await request.get("/api/member/interests")).json();
  const coffee = categories.find((c: { name: string }) => c.name === "咖啡").id;
  expect((await request.put("/api/member/interests", { data: { categoryIds: [coffee] } })).ok()).toBe(true);
  await page.goto("/surveys");
  await expect(page.getByText("目前沒有符合興趣或習慣的任務，以下是所有可以參與的任務。")).toBeVisible();
  await expect(page.getByTestId(/^recommendation-/)).toHaveCount(4);
});

test("推薦失敗時提示，活動與 U 問卷仍可瀏覽完整的一般任務清單", async ({ page }) => {
  await page.route("**/api/member/recommendations", (route) => route.abort());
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
