import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { aiDialog, breakAi, draftFailed, shootDialog } from "./ai-failure";
import { chooseAutoPublish, createFromCandidate, generateCandidates, logInAs } from "./admin";
import { evidence } from "./evidence";
import { fact } from "./facts";

function resetDemoDatabase() {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

async function fillBrief(page: Page, overrides: { endDate?: string } = {}) {
  await page.goto("/admin/campaigns/generate");
  await expect(page.getByText("模擬 AI：只驗證操作流程")).toBeVisible();
  await page.getByLabel("合作品牌").selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("目標客群（選填）").selectOption({ label: "上班族咖啡愛好者" });
  await page.getByLabel("關鍵字").fill("推廣冬季新品");
  await page.getByLabel("任務模板").selectOption({ label: "品牌問卷" });
  await page.getByLabel("開始日").fill("2026-12-20");
  await page.getByLabel("結束日").fill(overrides.endDate ?? "2027-01-31");
  await page.getByLabel("預算（點）").fill("5000");
}
const candidate = (page: Page, number: number) => page.getByTestId(`candidate-${number}`);
const title = (page: Page, number: number) => candidate(page, number).getByRole("heading", { level: 2 }).innerText();
const gapsDialog = (page: Page) => page.getByRole("dialog", { name: "有些欄位沒有填" });
const settled = (page: Page) => expect(gapsDialog(page)).toHaveCSS("opacity", "1");

test("留空的選填欄位先告知，可以返回填寫；產生 3 個方案，換一個版本只換那一個，選中的才建立", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin");
  await page.getByRole("link", { name: "用 AI 產生活動" }).click();
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(page.getByRole("alert")).toContainText("還沒填寫：合作品牌、關鍵字、任務模板、開始日、結束日、預算");
  await fillBrief(page);
  await expect(page.getByLabel(/^文案字數上限/)).toHaveValue("200");
  await page.screenshot({ path: evidence("campaign-candidates/1-form.png"), fullPage: true });

  // 每人點數超過模板上限時先擋下，不用等 AI 產生後才失敗
  await page.getByLabel("會員回饋點數（選填）").fill("8000");
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(page.getByRole("alert")).toContainText("會員回饋點數是每人拿到的點數，品牌問卷須為 1–200 點");
  await page.getByLabel("會員回饋點數（選填）").fill("");

  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(gapsDialog(page).getByRole("heading", { name: "由 AI 建議" })).toBeVisible();
  await expect(gapsDialog(page).getByRole("listitem")).toHaveText(["會員回饋點數", "文案風格"]);
  await expect(gapsDialog(page).getByRole("heading", { name: "沒有贈品" })).toBeVisible();
  await expect(gapsDialog(page)).toContainText("沒有填贈品，活動不會提到贈品");
  // 標題離自己的內文比離上一段近
  const box = async (text: string) => (await gapsDialog(page).getByText(text, { exact: true }).boundingBox())!;
  const [above, heading, below] = [await box("文案風格"), await box("沒有贈品"), await box("沒有填贈品，活動不會提到贈品。")];
  expect(below.y - heading.y - heading.height).toBeLessThan((heading.y - above.y - above.height) / 2);
  await settled(page);
  await page.screenshot({ path: evidence("campaign-candidates/2-gaps.png") });
  await gapsDialog(page).getByRole("button", { name: "返回填寫" }).click();
  await expect(page.getByLabel("關鍵字")).toHaveValue("推廣冬季新品");
  await expect(page.getByLabel("預算（點）")).toHaveValue("5000");
  await page.getByLabel("文案風格（選填）").selectOption({ label: "品牌專屬" });
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(gapsDialog(page).getByRole("listitem")).toHaveText(["會員回饋點數"]);
  await gapsDialog(page).getByRole("button", { name: "確認並產生" }).click();

  await expect(page.getByTestId(/^candidate-/)).toHaveCount(3);
  await expect(page.getByText("模擬 AI：只驗證操作流程")).toBeVisible();
  await expect(fact(candidate(page, 1), "獎勵")).toHaveText("50 點");
  // 比較方案時不標來源；建立後在活動頁才列出哪些是 AI 建議
  await expect(candidate(page, 1).getByText("AI 建議")).toHaveCount(0);
  await expect(fact(candidate(page, 1), "文案風格")).toHaveText("品牌專屬");
  await expect(fact(candidate(page, 1), "贈品")).toHaveText("沒有贈品");
  const before = [await title(page, 1), await title(page, 2), await title(page, 3)];
  expect(new Set(before).size).toBe(3);
  await expect(page.getByRole("button", { name: "請先選擇方案" })).toBeDisabled();
  // 操作列固定在底部，畫面高一點才不會擋到方案
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.screenshot({ path: evidence("campaign-candidates/3-candidates.png") });

  await page.getByRole("button", { name: "換一個版本：方案 2" }).click();
  await expect(candidate(page, 2).getByRole("heading", { level: 2 })).not.toHaveText(before[1]);
  expect([await title(page, 1), await title(page, 3)]).toEqual([before[0], before[2]]);

  await page.getByLabel("選擇方案 1").check();
  await page.getByLabel("選擇方案 2").check();
  const chosen = [await title(page, 1), await title(page, 2)];
  await page.getByRole("button", { name: "建立 2 個活動" }).click();
  await expect(page.getByRole("heading", { name: "已建立 2 個活動" })).toBeVisible();
  await page.screenshot({ path: evidence("campaign-candidates/4-created.png"), fullPage: true });
  await page.getByRole("link", { name: "查看活動清單" }).click();
  for (const name of chosen) await expect(page.getByRole("link", { name }).first()).toBeVisible();
  for (const name of [before[1], before[2]]) await expect(page.getByRole("link", { name })).toHaveCount(0);

  // 活動頁標明哪些內容是 AI 建議
  await page.getByRole("link", { name: chosen[0] }).first().click();
  await expect(page.getByRole("heading", { name: "AI 產生時的依據" })).toBeVisible();
  await expect(fact(page.getByRole("main"), "獎勵點數").last()).toContainText("AI 建議");
  await expect(fact(page.getByRole("main"), "品牌").last()).toContainText("表單填寫");
  await page.getByRole("heading", { name: "AI 產生時的依據" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: evidence("campaign-candidates/5-campaign-sources.png"), fullPage: true });
});

test("品牌沒填語氣時不能選品牌專屬並說明原因；填了贈品時方案照填寫的顯示", async ({ page }) => {
  await fillBrief(page);
  const style = page.getByLabel("文案風格（選填）");
  await style.selectOption({ label: "品牌專屬" });
  await page.getByLabel("合作品牌").selectOption({ label: "麥穗烘焙所" });
  await expect(style).toHaveValue("");
  await expect(style.getByRole("option", { name: "品牌專屬" })).toHaveCount(0);
  await expect(page.getByText("這個品牌沒有填寫品牌語氣，不能選「品牌專屬」。")).toBeVisible();
  await page.getByLabel("合作品牌").selectOption({ label: "雲豆咖啡" });
  await style.selectOption({ label: "正式" });
  await page.getByLabel("會員回饋點數（選填）").fill("40");
  await page.getByLabel("贈品名稱").fill("雲豆隨行杯");
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "還不能產生方案" })).toContainText("還缺少：數量、領取方式");
  await page.getByLabel("贈品數量").fill("100");
  await page.getByLabel("贈品領取方式").fill("到適用門市出示完成畫面領取");
  // 選填都填了，不用再問
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await expect(page.getByTestId(/^candidate-/)).toHaveCount(3);
  await expect(fact(candidate(page, 3), "贈品")).toHaveText("雲豆隨行杯，共 100 份");
  await expect(fact(candidate(page, 3), "獎勵")).toHaveText("40 點");
});

test("手機直式也能比較與選擇，不必左右捲動", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillBrief(page);
  await generateCandidates(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: evidence("campaign-candidates/6-candidates-portrait.png"), fullPage: true });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("選好方案進到活動頁時，自動產生第一張圖片；只做一次，由人決定要不要選用", async ({ page }) => {
  await fillBrief(page);
  await generateCandidates(page);
  await createFromCandidate(page);
  await expect(page.getByRole("button", { name: "選用第 1 張" })).toBeVisible();
  await expect(page.getByText(/已產生 1／3 張/)).toBeVisible();
  await expect(page.getByRole("img", { name: "手機預覽" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/campaigns\/[^/?]+$/);
  await page.reload();
  await expect(page.getByText(/已產生 1／3 張/)).toBeVisible();
  await expect(page.getByRole("button", { name: "產生圖片", exact: true })).toBeEnabled();
  await page.screenshot({ path: evidence("campaign-candidates/7-first-image.png"), fullPage: true });
});

test("一次建立多個活動時，打開每個活動才各自產生第一張；圖片失敗不影響活動", async ({ page }) => {
  await fillBrief(page);
  await generateCandidates(page);
  const names = [await title(page, 1), await title(page, 2)];
  await page.getByLabel("選擇方案 1").check();
  await page.getByLabel("選擇方案 2").check();
  await page.getByRole("button", { name: "建立 2 個活動" }).click();
  await page.getByRole("link", { name: names[0] }).click();
  await expect(page.getByText(/已產生 1／3 張/)).toBeVisible();
  await page.goBack();
  await page.route("**/api/admin/campaigns/*/images", (route) => route.fulfill({ status: 503, json: { error: "圖片產生失敗" } }));
  await page.goto("/admin");
  const href = await page.getByRole("link", { name: names[1] }).first().getAttribute("href");
  await page.goto(`${href}?generate=image`);
  await expect(page.getByText("圖片產生失敗")).toBeVisible();
  await expect(page.getByLabel("活動名稱", { exact: true })).toHaveValue(names[1]);
  await expect(page.getByRole("button", { name: "核准並發布" })).toBeEnabled();
});

test("AI 產生的活動直接進入待審核，點鑽人員核准並發布後才會出現在會員端", async ({ page }) => {
  await fillBrief(page);
  await generateCandidates(page);
  await createFromCandidate(page);
  await expect(page.getByLabel("活動名稱", { exact: true })).toHaveValue(/推廣冬季新品/);
  await expect(page.getByText("AI 草稿")).toBeVisible();
  await expect(page.getByLabel("獎勵點數", { exact: true })).toHaveValue("50");
  await expect(page.getByLabel("名額", { exact: true })).toHaveValue("100");

  await expect(page.getByText("這是 AI 產生的活動，請審核內容，再核准並發布或退回。")).toBeVisible();
  await expect(page.getByRole("row", { name: /AI 送審/ })).toBeVisible();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await page.goto("/surveys");
  await expect(page.getByText(/推廣冬季新品/).first()).toBeVisible();
});

test("自動發布預設關閉；編輯看不到這個選項", async ({ page }) => {
  await fillBrief(page);
  await expect(page.getByText("全部人工審核", { exact: true })).toBeVisible();
  await expect(page.getByText("AI 產生的活動都會進入待審核")).toBeVisible();
  await logInAs(page, "ep01");
  await fillBrief(page);
  await expect(page.getByText("選中的方案建立後會進入待審核")).toBeVisible();
  await expect(page.getByRole("button", { name: /自動發布/ })).toHaveCount(0);
});

test("自動發布：自己填了回饋點數又通過審核規則才由系統發布；獎勵由 AI 建議時停在待審核", async ({ page }) => {
  await fillBrief(page);
  await chooseAutoPublish(page);
  await generateCandidates(page);
  await expect(page.getByText("獎勵由 AI 建議，所以這次不會自動發布")).toBeVisible();
  await createFromCandidate(page);
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();

  await fillBrief(page);
  await page.getByLabel("會員回饋點數（選填）").fill("50");
  await chooseAutoPublish(page);
  await generateCandidates(page);
  await expect(page.getByText("建立後會直接發布")).toBeVisible();
  await createFromCandidate(page);
  await expect(page.getByText("系統（自動發布）").first()).toBeVisible();
  await expect(page.getByText("未經人工核准")).toBeVisible();
  await page.screenshot({ path: evidence("campaign-candidates/7-auto-published.png"), fullPage: true });
});

test("規則不符時方案就提示，建立後停在待審核，不會自動發布", async ({ page }) => {
  await fillBrief(page, { endDate: "2027-12-31" });
  await page.getByLabel("會員回饋點數（選填）").fill("50");
  await chooseAutoPublish(page);
  await generateCandidates(page);
  await expect(candidate(page, 1).getByText("品牌問卷活動最長 90 天")).toBeVisible();
  await createFromCandidate(page);
  await expect(page.getByRole("region", { name: "狀態與審核" }).getByText("品牌問卷活動最長 90 天")).toBeVisible();
  // 停在待審核，可以修正或退回
  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "退回", exact: true })).toBeVisible();
});

test("AI 失敗時保留輸入與已產生的方案，可重試或手動建立活動", async ({ page }) => {
  await fillBrief(page);
  await breakAi(page, "**/api/admin/campaign-candidates", draftFailed, "quota");
  await page.getByRole("button", { name: "產生 3 個方案" }).click();
  await gapsDialog(page).getByRole("button", { name: "確認並產生" }).click();
  await expect(aiDialog(page)).toContainText("原因：API 額度用完或請求太頻繁");
  await expect(aiDialog(page)).toContainText("到 AI Studio 檢查每日額度");
  await shootDialog(page, evidence("campaign-candidates/8-ai-failed.png"));
  await aiDialog(page).getByRole("button", { name: "知道了" }).click();
  await expect(page.getByRole("alert")).toContainText("你填寫的內容與已產生的方案都已保留");
  await expect(page.getByLabel("關鍵字")).toHaveValue("推廣冬季新品");
  await expect(page.getByLabel("預算（點）")).toHaveValue("5000");
  await expect(page.getByRole("link", { name: "手動建立活動" }).first()).toBeVisible();

  // 重試時不再問一次
  await page.unroute("**/api/admin/campaign-candidates");
  await page.getByRole("button", { name: "重試" }).click();
  await expect(page.getByTestId(/^candidate-/)).toHaveCount(3);

  await breakAi(page, "**/api/admin/campaign-candidates/replacement", draftFailed, "quota");
  const titles = [await title(page, 1), await title(page, 2), await title(page, 3)];
  await page.getByRole("button", { name: "換一個版本：方案 1" }).click();
  await aiDialog(page).getByRole("button", { name: "知道了" }).click();
  expect([await title(page, 1), await title(page, 2), await title(page, 3)]).toEqual(titles);
  await page.getByRole("button", { name: "返回修改需求" }).click();
  await expect(page.getByLabel("關鍵字")).toHaveValue("推廣冬季新品");
  await page.getByRole("button", { name: "查看已產生的方案" }).click();
  expect(await title(page, 1)).toBe(titles[0]);
});

/** #56：同一筆 AI 產生的活動從管理端走到會員核銷，再回查管理端。 */
test("AI 品牌問卷完整主線：產生、人工核准、累點、兌券、核銷與紀錄", async ({ page }) => {
  await fillBrief(page);
  await expect(page.getByText("全部人工審核", { exact: true })).toBeVisible();
  await generateCandidates(page);
  await createFromCandidate(page);
  const nameField = page.getByLabel("活動名稱", { exact: true });
  await expect(nameField).toHaveValue(/推廣冬季新品/);
  const name = await nameField.inputValue();
  const detailUrl = page.url();
  const id = new URL(detailUrl).pathname.split("/").at(-1);
  expect(id).toBeTruthy();
  expect(id).not.toBe("generate");

  await expect(page.getByText("待審核", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: /AI 送審/ })).toBeVisible();
  await page.goto("/surveys");
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await page.goto(detailUrl);
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText(/^已發布/).first()).toBeVisible();
  await page.goto("/surveys");
  const card = page.getByTestId(new RegExp(`^(campaign|recommendation)-${id}$`));
  await expect(card).toContainText(name);
  await card.getByRole("link", { name: `品牌問卷：${name}` }).click();

  const balance = (points: number) => expect(page.getByText(`點數餘額 ${points} 點`).first()).toBeVisible();
  const memberTab = (label: string) => page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link", { name: label, exact: true });
  await expectBalanceForNewMember();
  await page.getByRole("group", { name: "你對雲豆咖啡的「推廣冬季新品」有興趣嗎？" }).getByLabel("我會想試試看").check();
  await page.getByLabel("你對雲豆咖啡有什麼想法或建議？").fill("新品太甜，希望可以選半糖。");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();
  await balance(50);

  const voucher = "雲豆咖啡燕麥拿鐵兌換券";
  await memberTab("商城").click();
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("button", { name: "確認兌換" }).click();
  await expect(page.getByRole("status").filter({ hasText: "兌換成功" })).toBeVisible();
  await balance(10);
  await memberTab("個人").click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("link", { name: "雲豆咖啡 信義店" }).click();
  await expect(page.getByRole("heading", { name: "雲豆咖啡 信義店" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Google 地圖導航" })).toBeVisible();

  await memberTab("個人").click();
  await page.getByRole("link", { name: "我的票券" }).click();
  await page.getByRole("link", { name: voucher }).click();
  await page.getByRole("button", { name: "核銷", exact: true }).click();
  await expect(page.getByRole("img", { name: /的 QR code$/ })).toBeVisible();
  await page.getByRole("button", { name: "確認核銷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "核銷成功" })).toBeVisible();
  await expect(page.getByRole("button", { name: "確認核銷" })).toHaveCount(0);

  // 回到同一個 AI 產生的問卷，而不是預先準備的活動。
  await page.goto(detailUrl);
  const summary = page.getByTestId("survey-summary");
  await expect(summary).toContainText("只驗證操作流程");
  const sweetness = summary.locator("[data-testid^=summary-point-]", { hasText: "甜度偏高" });
  await sweetness.getByRole("button", { name: /查看原文/ }).click();
  await expect(sweetness).toContainText("新品太甜，希望可以選半糖。");
  await page.getByRole("button", { name: /最近 10 筆任務驗證與發點紀錄/ }).click();
  await expect(page.getByTestId("recent-records").getByRole("row", { name: /demo-member.*通過.*\+50 點/ })).toBeVisible();
  await page.goto("/admin/redemptions");
  await expect(page.getByRole("row", { name: /燕麥拿鐵兌換券.*已使用.*雲豆咖啡 大安店/ })).toBeVisible();

  async function expectBalanceForNewMember() {
    // 初始餘額以個人頁確認，再回到同一筆問卷。
    await memberTab("個人").click();
    await balance(0);
    await page.goto(`/tasks/${id}`);
  }
});
