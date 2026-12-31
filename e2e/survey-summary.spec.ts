import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { aiDialog, breakAi, summaryFailed, shootDialog } from "./ai-failure";
import { evidence } from "./evidence";
import { fact } from "./facts";

const autumn = "campaign-cloudbean-autumn-survey";

function resetDemoDatabase() {
  // 專案只用一個 worker，這個資料庫只給 E2E 使用。
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], {
    env: { ...process.env, UUPON_DB: "data/e2e.db" },
  });
}

/** 逐頁讀完 18 則原文；每頁都不能出現電話或會員編號 */
async function readAllOriginals(page: Page): Promise<string> {
  const originals = page.getByTestId("survey-responses");
  await expect(originals.getByTestId(/^survey-response-/)).toHaveCount(10);
  const first = await originals.innerText();
  await originals.getByRole("button", { name: "下一頁" }).click();
  await expect(originals.getByTestId(/^survey-response-/)).toHaveCount(8);
  await expect(originals.getByTestId("survey-response-18")).toBeVisible();
  await expect(originals.getByRole("button", { name: "下一頁" })).toBeDisabled();
  const text = first + await originals.innerText();
  expect(text).not.toMatch(/0912|demo-survey-member/);
  return text;
}

test.beforeEach(resetDemoDatabase);
test.afterAll(resetDemoDatabase);

test("點鑽人員查看已結束問卷的摘要，並從重點開啟相關原文", async ({ page }) => {
  await page.goto(`/admin/campaigns/${autumn}`);
  const summary = page.getByTestId("survey-summary");
  await expect(summary.getByRole("heading", { name: "問卷摘要" })).toBeVisible();
  await expect(summary).toContainText("目前為模擬 AI（關鍵字對照），只驗證操作流程");
  await expect(summary).toContainText("共 18 則去識別化回覆");
  await expect(summary.getByText("我會想試試看", { exact: true })).toBeVisible();

  const sweetness = summary.locator("[data-testid^=summary-point-]", { hasText: "甜度偏高" });
  await sweetness.getByRole("button", { name: "查看原文（3 則）" }).click();
  await expect(sweetness).toContainText("楓糖拿鐵太甜了，希望可以選半糖。");
  await expect(sweetness).toContainText("糖漿可以少一點");
  await expect(sweetness).not.toContainText("甜度剛好");
  await expect(sweetness).toContainText("不滿意");
  await expect(sweetness).toContainText("3 則，佔 17%");
  // 沒有歸入重點的回覆另外列出，點鑽人員可以檢查遺漏
  const uncited = summary.getByTestId("summary-uncited");
  await uncited.getByRole("button", { name: /^查看原文/ }).click();
  await expect(uncited).toContainText("有新品可以打 [已遮蔽] 通知我。");
  await page.screenshot({ path: evidence("mvp-09/1-summary-with-originals.png"), fullPage: true });

  const originals = page.getByTestId("survey-responses");
  await page.getByRole("button", { name: "問卷原文（去識別化，共 18 則）" }).click();
  expect(await readAllOriginals(page)).toContain("有新品可以打 [已遮蔽] 通知我。");
});

test("摘要重點可以依意見性質篩選，也可以重新產生", async ({ page }) => {
  await page.goto(`/admin/campaigns/${autumn}`);
  const summary = page.getByTestId("survey-summary");
  const points = summary.getByTestId(/^summary-point-/);
  await expect(points).toHaveCount(7);
  await summary.getByRole("button", { name: /^稱讚/ }).click();
  await expect(points).toHaveCount(1);
  await expect(points).toContainText("喜歡秋季飲品的風味");
  const regenerated = page.waitForResponse((r) => r.url().endsWith("/survey-summary?refresh=1") && r.ok());
  await summary.getByRole("button", { name: "重新產生摘要" }).click();
  await regenerated;
  await expect(points).toHaveCount(7);
});

test("摘要失敗時提示，點鑽人員仍能查看全部問卷原文", async ({ page }) => {
  await breakAi(page, "**/api/admin/campaigns/*/survey-summary*", summaryFailed, "quota");
  await page.goto(`/admin/campaigns/${autumn}`);
  await expect(aiDialog(page)).toContainText("原因：API 額度用完或請求太頻繁");
  await shootDialog(page, evidence("mvp-09/2-summary-failed-dialog.png"));
  await page.keyboard.press("Escape");
  await expect(aiDialog(page)).toBeHidden();
  await expect(page.getByTestId("survey-summary")).toContainText(summaryFailed);
  await expect(page.getByTestId("survey-summary").getByText("我會想試試看", { exact: true })).toBeVisible();
  await expect(page.getByTestId("survey-summary").locator("[data-testid^=summary-point-]")).toHaveCount(0);
  // 摘要失敗時原文直接展開
  await expect(page.getByTestId("survey-response-1")).toBeVisible();
  await page.screenshot({ path: evidence("mvp-09/2-summary-failed-originals.png"), fullPage: true });
  expect(await readAllOriginals(page)).toContain("楓糖拿鐵太甜了，希望可以選半糖。");
});

test("會員填寫開放式題目，點鑽人員在同一活動看到去識別化的原文", async ({ page, request }) => {
  const created = await request.post("/api/admin/campaigns", { data: { actor: "E2E", draft: {
    name: "雲豆咖啡冬季新品意見", brandId: "brand-cloudbean", storeIds: ["store-cloudbean-xinyi"], templateId: "survey",
    templateFields: { questions: ["你想試喝冬季新品嗎？"], openQuestions: ["你對冬季新品有什麼建議？"] },
    copy: "留下建議送 30 點", startDate: "2026-12-20", endDate: "2027-01-15",
    reward: 30, quota: 50, budget: 1500, placement: "task-center-top",
  } } });
  expect(created.status()).toBe(201);
  const id = (await created.json()).campaign.id as string;
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, { data: { actor: "E2E", action } })).ok()).toBe(true);
  }

  await page.goto(`/tasks/${id}`);
  await expect(fact(page, "完成條件")).toHaveText("回答 2 題問卷。");
  await expect(page.getByText("請不要填寫姓名、電話等個人資料。")).toBeVisible();
  await page.getByRole("group", { name: "你想試喝冬季新品嗎？" }).getByLabel("我會想試試看").check();
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("alert")).toContainText("開放式題目請填寫 1–200 字");
  await page.getByLabel("你對冬季新品有什麼建議？").fill("希望有無糖的熱可可，聯絡我 0987654321");
  await page.screenshot({ path: evidence("mvp-09/3-member-open-question.png"), fullPage: true });
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 30 點" })).toBeVisible();

  await page.goto(`/admin/campaigns/${id}`);
  await page.getByRole("button", { name: /^問卷原文/ }).click();
  const response = page.getByTestId("survey-response-1");
  await expect(response).toContainText("希望有無糖的熱可可，聯絡我 [已遮蔽]");
  await expect(page.getByTestId("survey-responses")).not.toContainText("demo-member");
});

for (const width of [390, 1280]) {
  test(`摘要圖表獨立切換與其他意見篩選 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/admin/campaigns/${autumn}#survey-summary`);
    const summary = page.getByTestId("survey-summary");
    const charts = summary.getByRole("figure");
    const choice = charts.first();
    const opinions = charts.last();
    await expect(choice.getByRole("button", { name: "柱狀圖", pressed: true })).toBeVisible();
    await expect(opinions.getByRole("button", { name: "圓餅圖", pressed: true })).toBeVisible();
    await expect(choice).toContainText("10 票");
    await expect(opinions).toContainText(/共 \d+ 則回覆、\d+ 個意見/);
    expect(await charts.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth))).toBe(true);
    await summary.screenshot({ path: evidence(`issue-78/charts-${width}.png`) });
    await choice.getByRole("button", { name: "圓餅圖" }).click();
    await opinions.getByRole("button", { name: "柱狀圖" }).click();
    await expect(choice.getByRole("button", { name: "圓餅圖", pressed: true })).toBeVisible();
    await summary.getByRole("button", { name: /^其他意見/ }).click();
    await expect(summary.getByTestId(/^summary-point-/)).toHaveCount(1);
    await expect(summary.getByTestId("summary-uncited")).toBeVisible();
  });
}

test("已發布問卷沒有回覆時說明空狀態，不顯示虛構比例", async ({ page }) => {
  await page.goto("/admin/campaigns/campaign-dailypick-survey");
  const summary = page.getByTestId("survey-summary");
  await expect(summary).toContainText("共 0 則去識別化回覆");
  await expect(summary).toContainText("目前沒有可統計的資料");
  await expect(summary).not.toContainText("%");
});
