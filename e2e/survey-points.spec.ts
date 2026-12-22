import { expect, test } from "@playwright/test";
import { evidence } from "./evidence";
import { fact } from "./facts";

test("會員完成雲豆咖啡問卷後取得點數，點鑽管理端可核對發點", async ({ page, request }) => {
  const id = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    expect((await request.post(`/api/admin/campaigns/${id}/actions`, {
      data: { actor: "點鑽人員（展示）", action },
    })).ok()).toBe(true);
  }

  await page.goto("/");
  await expect(page.getByText("點數餘額 0 點")).toBeVisible();
  const card = page.getByTestId(`campaign-${id}`);
  // 整張卡可點，直接進入任務頁
  await card.getByRole("link", { name: "品牌問卷：雲豆咖啡新品" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "雲豆咖啡新品" })).toBeVisible();
  await expect(fact(page, "資格")).toHaveText("可參與");
  await expect(fact(page, "完成條件")).toHaveText("每題選擇一個模擬答案。");
  await expect(fact(page, "獎勵")).toHaveText("50 點");
  await expect(fact(page, "進度")).toHaveText("尚未完成");
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("alert")).toContainText("請為每題選擇有效的模擬答案");
  await page.getByLabel("你想試喝季節新品嗎？").selectOption({ label: "我會想試試看" });
  await page.getByRole("button", { name: "提交問卷" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已取得 50 點" })).toBeVisible();
  await expect(fact(page, "進度")).toHaveText("已完成");
  await page.reload();
  await expect(fact(page, "資格")).toHaveText("已領取點數");
  await expect(page.getByRole("button", { name: "提交問卷" })).toHaveCount(0);
  await page.screenshot({ path: evidence("mvp-02/1-task-completed.png"), fullPage: true });

  await page.getByRole("link", { name: "查看點數取得紀錄" }).click();
  await expect(page.getByText("點數餘額 50 點")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /品牌問卷.*雲豆咖啡新品.*\+50 點/ })).toBeVisible();
  await page.screenshot({ path: evidence("mvp-02/2-member-points.png"), fullPage: true });
  await page.goto("/");
  await expect(page.getByText("點數餘額 50 點")).toBeVisible();

  await page.goto(`/admin/campaigns/${id}`);
  await expect(page.getByRole("heading", { name: "任務驗證紀錄" })).toBeVisible();
  await expect(page.getByRole("row", { name: /未通過.*請為每題選擇有效的模擬答案/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "通過", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "發點紀錄" })).toBeVisible();
  await expect(page.getByRole("row", { name: /demo-member.*\+50 點/ })).toHaveCount(1);
  // 驗證與發點紀錄不帶問卷答案；答案只出現在獨立的「問卷原文（去識別化）」區塊（#9）
  for (const records of ["task-verifications", "task-grants"]) {
    await expect(page.getByTestId(records)).not.toContainText("我會想試試看");
  }
  await expect(page.getByTestId("survey-responses")).not.toContainText("demo-member");
  await page.screenshot({ path: evidence("mvp-02/3-admin-records.png"), fullPage: true });
});
