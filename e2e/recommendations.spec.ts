import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidence } from "./evidence";

const bakery = "campaign-wheatfield-demo";
const coffeeSurvey = "campaign-cloudbean-survey";
const coffeePurchase = "campaign-cloudbean-purchase";
/** 示範資料中版位是「為你推薦」的活動 */
const assigned = "campaign-haoshi-purchase";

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

const recommendedOrder = async (page: Page) => {
  await expect(page.getByTestId(/^recommendation-/).first()).toBeVisible();
  return (await page.getByTestId(/^recommendation-/).evaluateAll((els) => els.map((el) => el.getAttribute("data-testid"))))
    .map((id) => id!.replace("recommendation-", ""));
};

test("在「個人」選擇咖啡興趣後，活動與 U 問卷優先推薦咖啡任務，並可查看資格、條件與獎勵", async ({ page, request }) => {
  await publishCoffeeTasks(request);
  await page.goto("/surveys");
  expect(await recommendedOrder(page)).toHaveLength(3);
  // 興趣只在「個人」設定，推薦也不寫原因
  await expect(page.getByRole("button", { name: /感興趣的類別/ })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByText(/符合你的興趣|你最近有/)).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-08/1-before-interests.png"), fullPage: true });

  await page.getByRole("main").getByRole("link", { name: "設定興趣" }).click();
  await page.getByRole("button", { name: "感興趣的類別：尚未選擇" }).click();
  await page.getByRole("checkbox", { name: "咖啡", exact: true }).check();
  await page.getByRole("button", { name: "儲存興趣" }).click();
  // 儲存後興趣框收合，標題寫出已選的類別
  await expect(page.getByRole("button", { name: "感興趣的類別：咖啡" })).toHaveAttribute("aria-expanded", "false");
  await page.goto("/surveys");
  expect((await recommendedOrder(page))[0]).toBe(coffeeSurvey);
  // 沒被推薦的問卷仍在下方清單，不會漏掉
  for (const id of [bakery, "campaign-sunnytea-survey", "campaign-haoshi-survey", "campaign-dailypick-survey"]) {
    await expect(page.locator(`[data-testid="campaign-${id}"], [data-testid="recommendation-${id}"]`).first()).toBeVisible();
  }

  // 活動：點鑽人員指定的排最前面，接著是符合興趣的
  await page.goto("/tasks");
  expect((await recommendedOrder(page)).slice(0, 2)).toEqual([assigned, coffeePurchase]);
  const purchase = page.getByTestId(`recommendation-${coffeePurchase}`);
  await expect(purchase).toContainText("資格：可參與");
  await expect(purchase).toContainText("條件：在適用門市消費滿 NT$150");
  await expect(purchase).toContainText("+30 點");
  await page.screenshot({ path: evidence("mvp-08/2-coffee-first.png"), fullPage: true });

  await purchase.getByRole("link", { name: "指定消費：雲豆咖啡門市消費" }).click();
  await expect(page).toHaveURL(new RegExp(`/tasks/${coffeePurchase}$`));
  await expect(page.getByRole("heading", { level: 1, name: "雲豆咖啡門市消費" })).toBeVisible();
});

test("點鑽人員把版位指定為「為你推薦」並發布後，會員在推薦的第一個看到", async ({ page }) => {
  await page.goto(`/admin/campaigns/${coffeeSurvey}`);
  await page.getByLabel("版位").selectOption({ label: "為你推薦" });
  await page.getByRole("button", { name: "儲存" }).click();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("已發布", { exact: true }).first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.goto("/surveys");
    expect((await recommendedOrder(page))[0]).toBe(coffeeSurvey);
  }
});

test("重新進入頁面時，隨機推薦的內容會改變", async ({ page }) => {
  const seen = new Set<string>();
  await expect(async () => {
    await page.goto("/surveys");
    seen.add(String(await recommendedOrder(page)));
    expect(seen.size).toBeGreaterThan(1);
  }).toPass({ timeout: 20_000 });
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
