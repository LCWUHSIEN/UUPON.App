import { expect, type Page } from "@playwright/test";
import { logIn } from "./test";

/** 換成另一個管理端帳號；直接呼叫登入 API，登入頁本身由 admin-login.spec.ts 檢查。已開啟的頁面要重新載入 */
export async function logInAs(page: Page, account: "ep01" | "ep02" | "mb01") {
  await logIn(page.request, account);
}

/** AI 產生活動時改用自動發布，會再問一次 */
export async function chooseAutoPublish(page: Page) {
  await page.getByRole("button", { name: /這次改用自動發布/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認自動發布" }).click();
  await expect(page.getByText("這次自動發布", { exact: true })).toBeVisible();
}

/** 按下產生；選填欄位留空時確認並產生，等到方案出現 */
export async function generateCandidates(page: Page) {
  await page.getByRole("button", { name: "產生 3 個方案", exact: true }).click();
  await page.getByRole("dialog", { name: "有些欄位沒有填" }).getByRole("button", { name: "確認並產生" }).click();
  await expect(page.getByTestId(/^candidate-/)).toHaveCount(3);
}

/** 選一個方案建立活動，會進到活動頁 */
export async function createFromCandidate(page: Page, number = 1) {
  await page.getByLabel(`選擇方案 ${number}`).check();
  await page.getByRole("button", { name: "建立 1 個活動" }).click();
  await expect(page.getByRole("region", { name: "狀態與審核" })).toBeVisible();
}
