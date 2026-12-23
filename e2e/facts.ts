import type { Page } from "@playwright/test";

/** 「標籤＋內容」清單中，某個標籤的內容（例如任務頁的「資格」） */
export const fact = (page: Page, label: string) =>
  page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

/** 示範問卷（一題選擇題、一題開放式題目）的有效答案，給直接呼叫 API 的測試使用 */
export const demoAnswers = [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 1, text: "希望口味淡一點" }];
