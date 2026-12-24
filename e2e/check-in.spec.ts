import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";

/* 每日簽到（ADR 0026）：平台固定任務，在「個人」 */

test.beforeEach(() => {
  execFileSync(process.execPath, ["--import", "tsx", "src/server/seed-cli.ts"], { env: { ...process.env, UUPON_DB: "data/e2e.db" } });
});

test("在「個人」簽到集滿 7 天取得點數；首頁不顯示；隔天開始新的一輪", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "首頁精選" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("check-in")).toHaveCount(0);
  await page.goto("/me");
  const card = page.getByTestId("check-in");
  await expect(card.getByRole("img", { name: "已簽到 6 天，共 7 天" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: evidence("check-in/1-progress.png") });
  await card.getByRole("button", { name: "今天簽到" }).click();
  await expect(card.getByText("簽到集滿，已取得 20 點。")).toBeVisible();
  await expect(page.getByTestId("points-balance")).toContainText("20 點");
  await page.screenshot({ path: evidence("check-in/2-collected.png") });

  await page.reload();
  await expect(card.getByRole("button", { name: "今天已簽到" })).toBeDisabled();
  await expect(card.getByText("已集滿 7 天，明天開始新的一輪。")).toBeVisible();
  // 感興趣的類別預設收合
  await expect(page.getByRole("button", { name: "感興趣的類別：尚未選擇" })).toHaveAttribute("aria-expanded", "false");
  await page.screenshot({ path: evidence("check-in/3-me.png"), fullPage: true });

  await request.put("/api/settings/display-time", { data: { displayTime: "2026-12-21T10:00" } });
  await page.reload();
  await card.getByRole("button", { name: "今天簽到" }).click();
  await expect(card.getByText("再簽到 6 天送 20 點，不必連續。")).toBeVisible();
});

test("各寬度的簽到卡都沒有左右捲動", async ({ page }) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/me");
    await expect(page.getByTestId("check-in")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
  }
});
