import type { Locator, Page } from "@playwright/test";

/** 「標籤＋內容」清單中，某個標籤的內容（例如任務頁的「資格」） */
export const fact = (page: Page | Locator, label: string) =>
  page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

/** 每一題都有效的答案：選擇題選第一個選項，給直接呼叫 API 的測試使用 */
export const answersTo = (questions: { index: number; kind: string; options: { value: string }[] }[]) => questions.map((q) =>
  q.kind === "text" ? { questionIndex: q.index, text: "希望口味淡一點" } : { questionIndex: q.index, optionId: q.options[0].value });
/** 手機寬度時展示列收成一行，先點開再切換示範會員 */
export async function switchMember(page: Page, label: string) {
  await page.getByLabel("示範會員").waitFor({ state: "attached" });
  const toggle = page.getByRole("button", { name: /^展示模式/ });
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  await page.getByLabel("示範會員").selectOption({ label });
}
/** 日日選物環保習慣的有效答案：選擇題用自己的選項 */
export const habitAnswers = [{ questionIndex: 0, optionId: "option-1" }, { questionIndex: 1, text: "希望口味淡一點" }];
/** 使用預設選項的示範問卷（一題選擇題、一題開放式題目）的有效答案 */
export const demoAnswers = [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, text: "希望口味淡一點" }];
