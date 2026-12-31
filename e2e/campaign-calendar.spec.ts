import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import Database from "better-sqlite3";
import { expect, test } from "./test";
import { generateCandidates } from "./admin";
import { evidence } from "./evidence";
import { fact } from "./facts";

/* 活動時間軸與月曆；以前從文件產生的活動（ADR 0028，已由 ADR 0037 取代）也在這裡檢查 */

test.beforeEach(() => {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
});

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const showMonth = async (page: Page, name: string) => {
  for (let i = 0; i < 6 && !(await page.getByRole("heading", { name }).isVisible()); i++) await page.getByRole("button", { name: "下個月" }).click();
};

test("用關鍵字建立多個活動後，在時間軸只看這次產生的，改期後審核", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/campaigns/generate");
  await page.getByLabel("合作品牌").selectOption({ label: "雲豆咖啡" });
  await page.getByLabel("關鍵字").fill("推廣冬季新品");
  await page.getByLabel("任務模板").selectOption({ label: "品牌問卷" });
  await page.getByLabel("開始日").fill("2027-01-05");
  await page.getByLabel("結束日").fill("2027-01-18");
  await page.getByLabel("預算（點）").fill("5000");
  await generateCandidates(page);
  const name = await page.getByTestId("candidate-1").getByRole("heading", { level: 2 }).innerText();
  await page.getByLabel("選擇方案 1").check();
  await page.getByLabel("選擇方案 2").check();
  await page.getByRole("button", { name: "建立 2 個活動" }).click();
  await page.getByRole("link", { name: "在時間軸上查看" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "活動時間軸" })).toBeVisible();
  await showMonth(page, "2027 年 1 月起");
  const bars = page.getByRole("button", { name: /・待審核/ });
  await expect(bars).toHaveCount(2);
  await page.screenshot({ path: evidence("campaign-calendar/1-calendar.png"), fullPage: true });

  await page.getByRole("button", { name: new RegExp(`^${name}・待審核`) }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("開始日", { exact: true }).fill("2027-01-20");
  await dialog.getByLabel("結束日").fill("2027-01-10");
  await expect(dialog.getByRole("button", { name: "儲存日期" })).toBeDisabled();
  await dialog.getByLabel("結束日").fill("2027-01-29");
  // 等對話框的淡入動畫結束
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await page.screenshot({ path: evidence("campaign-calendar/2-reschedule.png") });
  await dialog.getByRole("button", { name: "儲存日期" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: new RegExp(`^${name}・待審核`) }).click();
  await expect(dialog.getByLabel("開始日", { exact: true })).toHaveValue("2027-01-20");
  await dialog.getByRole("link", { name: "查看並審核" }).click();
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("已排程", { exact: true }).first()).toBeVisible();

  // 已排程的活動要先取消排程才能改期
  await page.goto("/admin/campaigns/calendar");
  await showMonth(page, "2027 年 1 月起");
  await page.getByRole("button", { name: new RegExp(`^${name}・已排程`) }).click();
  await expect(dialog.getByText("要先取消排程才能改期")).toBeVisible();
});

test("以前從文件產生的活動仍看得到依據，也能核准並發布", async ({ page }) => {
  const res = await page.request.post("/api/admin/campaigns", { data: { draft: {
    name: "雲豆冬季問卷", brandId: "brand-cloudbean", storeIds: ["store-cloudbean-xinyi"], templateId: "survey",
    templateFields: { questions: ["你想試喝熱燕麥拿鐵嗎？"], openQuestions: ["你平常什麼時候喝咖啡？"] }, copy: "完成品牌問卷可獲得 50 點。",
    startDate: "2027-01-05", endDate: "2027-01-18", reward: 50, quota: 100, budget: 5000,
  } } });
  const { campaign } = await res.json();
  await page.request.post(`/api/admin/campaigns/${campaign.id}/actions`, { data: { action: "submit" } });
  const db = new Database("data/e2e.db");
  db.prepare("INSERT INTO campaign_sources (campaign_id, plan_id, files, fields) VALUES (?, 'old-plan', ?, ?)").run(campaign.id, JSON.stringify(["一月企劃.txt"]),
    JSON.stringify({ budget: { origin: "document", quote: "預算 5,000", reason: null }, startDate: { origin: "note", quote: "改成 1/5", reason: null } }));
  db.close();

  await page.goto(`/admin/campaigns/${campaign.id}`);
  await expect(page.getByText("檔案：一月企劃.txt。")).toBeVisible();
  await expect(fact(page.getByRole("main"), "預算").last()).toHaveText("文件寫明「預算 5,000」");
  await expect(fact(page.getByRole("main"), "開始日").last()).toHaveText("補充說明「改成 1/5」");
  await page.getByRole("heading", { name: "AI 產生時的依據" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: evidence("campaign-calendar/5-old-document-campaign.png") });
  await page.getByRole("button", { name: "核准並發布" }).click();
  await expect(page.getByText("已排程", { exact: true }).first()).toBeVisible();
});

test("時間軸看得出重疊與空檔；直式手機的月曆改成清單；各寬度沒有左右捲動", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/admin/campaigns/generate", "/admin/campaigns/calendar"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow(page), `${path} ${width}`).toBeLessThanOrEqual(0);
    }
    if (width === 1440) await page.screenshot({ path: evidence("campaign-calendar/4-calendar-all.png"), fullPage: true });
    if (width === 1440) {
      // 同品牌日期重疊的活動分開排，接續的可以排在同一列
      const [bread, breakfast] = [page.getByRole("button", { name: /^酸種麵包品嚐/ }), page.getByRole("button", { name: /^麥穗烘焙所新年早餐/ })];
      expect(Math.abs((await bread.boundingBox())!.y - (await breakfast.boundingBox())!.y)).toBeGreaterThan(20);
      await page.getByRole("button", { name: "月曆", exact: true }).click();
      await expect(page.getByRole("region", { name: /的活動$/ })).toBeVisible();
    }
    if (width === 390) {
      // 時間軸自己左右滑動，一開始就看得到今天的活動
      const today = page.getByRole("button", { name: /^雲豆咖啡新品/ });
      await today.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top));
      await expect(today).toBeInViewport();
      await page.getByRole("button", { name: "月曆", exact: true }).click();
      await page.screenshot({ path: evidence("campaign-calendar/3-calendar-portrait.png") });
      await page.getByRole("button", { name: /^查看/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  }
});
