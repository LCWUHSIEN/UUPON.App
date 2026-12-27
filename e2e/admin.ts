import { expect, type Page } from "@playwright/test";

/** 管理端的展示控制平常收合，要改操作者、角色或展示時間時先點開 */
export async function openControls(page: Page) {
  const toggle = page.getByRole("button", { name: /^展示控制/ });
  if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  const controls = page.getByRole("region", { name: "展示控制" });
  await expect(controls.getByLabel("操作者", { exact: true })).toBeVisible();
  return controls;
}

export async function setOperator(page: Page, name: string) {
  await (await openControls(page)).getByLabel("操作者", { exact: true }).fill(name);
}

export async function switchRole(page: Page, role: string) {
  await (await openControls(page)).getByLabel("角色", { exact: true }).selectOption({ label: role });
}

/** AI 產生活動時改用自動發布，會再問一次 */
export async function chooseAutoPublish(page: Page) {
  await page.getByRole("button", { name: /這次改用自動發布/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認自動發布" }).click();
  await expect(page.getByText("這次自動發布", { exact: true })).toBeVisible();
}
