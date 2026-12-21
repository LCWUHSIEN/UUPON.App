import { expect, test } from "@playwright/test";

for (const width of [390, 320]) {
  test(`手機寬度 ${width}px：會員端下方導覽列的每個項目都完整顯示`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    const links = page.getByRole("navigation", { name: "會員端導覽" }).getByRole("link");
    await expect(links).toHaveCount(6);
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      // 左右各留 2px，字型稍大或有捲軸時也不會被切掉
      expect(box!.x).toBeGreaterThanOrEqual(2);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width - 2);
    }
  });
}

test("伺服器沒有回應 JSON（例如後端停止）時，顯示看得懂的錯誤", async ({ page }) => {
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>Bad Gateway</body></html>" }));
  await page.goto("/tasks");
  await expect(page.getByText("無法連線到伺服器，請確認伺服器已啟動後再試一次。").first()).toBeVisible();
  await expect(page.getByText(/Unexpected token/)).toHaveCount(0);
});
