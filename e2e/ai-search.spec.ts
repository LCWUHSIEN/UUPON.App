import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { evidence } from "./evidence";

const latte = "redemption-cloudbean-latte";
const question = "我現在附近哪裡可以用點數折抵咖啡？";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用；重建時也會關閉「模擬 AI 失敗」。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

/** 用 #2 的問卷取得 50 點，再兌換 40 點的燕麥拿鐵券 */
async function earnAndRedeem(request: APIRequestContext) {
  const campaign = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${campaign}/actions`, { data: { actor: "E2E", action } })).ok()).toBe(true);
  }
  const task = await (await request.get(`/api/member/tasks/${campaign}`)).json();
  const answers = task.questions.map((q: { index: number; kind: string }) =>
    q.kind === "text" ? { questionIndex: q.index, text: "希望口味淡一點" } : { questionIndex: q.index, optionId: "interested" });
  expect((await request.post(`/api/member/tasks/${campaign}/survey`, { data: { answers } })).status()).toBe(201);
  expect((await request.post("/api/member/redemptions", {
    data: { itemId: latte, requestId: "00000000-0000-4000-8000-0000000000e6", expectedPoints: 40 },
  })).status()).toBe(201);
}

test("用完整問句搜尋：顯示模擬 AI 標示與理解結果，兌券後現在可用", async ({ page, request }) => {
  await page.goto("/search");
  await expect(page.getByText("目前為模擬 AI（規則對照），只驗證操作流程")).toBeVisible();
  await page.getByLabel("想找什麼？", { exact: true }).fill(question);
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByText("AI 理解為：類別「咖啡」")).toBeVisible();
  const xinyi = page.getByTestId(`result-${latte}-store-cloudbean-xinyi`);
  await expect(xinyi).toContainText("需先兌券");
  await page.screenshot({ path: evidence("mvp-06/1-ai-needs-ticket.png"), fullPage: true });

  await earnAndRedeem(request);
  await page.reload();
  await expect(xinyi).toContainText("現在可用");
  await expect(page.getByTestId(/^result-/).first()).toContainText("現在可用");
  await page.screenshot({ path: evidence("mvp-06/2-ai-now-available.png"), fullPage: true });
});

test("AI 無法理解問句時提示，並可改用關鍵字搜尋", async ({ page }) => {
  await page.goto("/search");
  await page.getByLabel("想找什麼？", { exact: true }).fill("附近有壽司嗎？");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByText("AI 無法從這個問句找到可以搜尋的條件")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-06/3-not-understood.png"), fullPage: true });
  await page.getByRole("button", { name: "改用關鍵字搜尋" }).click();
  await expect(page.getByRole("textbox", { name: "關鍵字", exact: true })).toBeVisible();
});

test("管理端可以開關「模擬 AI 失敗」", async ({ page, request }) => {
  await page.goto("/admin");
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/settings/ai-failure") && r.ok()),
    page.getByLabel("模擬 AI 失敗", { exact: true }).check(),
  ]);
  expect((await (await request.get("/api/settings")).json()).aiFailure).toBe(true);
  await page.reload();
  await expect(page.getByLabel("模擬 AI 失敗", { exact: true })).toBeChecked();
});

test("AI 失敗時不留下上一題的結果，會員改用關鍵字搜尋繼續查找", async ({ page, request }) => {
  await page.goto(`/search?mode=ai&ask=${encodeURIComponent(question)}&location=xinyi&radius=3`);
  await expect(page.getByTestId(/^result-/).first()).toBeVisible();

  // 同一個頁面裡，AI 開始失敗後再問新問題
  expect((await request.put("/api/settings/ai-failure", { data: { enabled: true } })).ok()).toBe(true);
  await page.getByLabel("想找什麼？", { exact: true }).fill("附近哪裡可以折抵拿鐵？");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("AI 搜尋暫時無法使用");
  await expect(page.getByTestId(/^result-/)).toHaveCount(0);
  await expect(page.getByText("AI 理解為")).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-06/4-ai-failed.png"), fullPage: true });

  await page.getByRole("button", { name: "改用關鍵字搜尋" }).click();
  await page.getByRole("textbox", { name: "關鍵字", exact: true }).fill("拿鐵");
  await page.getByRole("button", { name: "搜尋", exact: true }).click();
  await expect(page.getByTestId(`result-${latte}-store-cloudbean-xinyi`)).toContainText("需先兌券");
});
