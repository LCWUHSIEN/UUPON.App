import type { Page } from "@playwright/test";

/** 「標籤＋內容」清單中，某個標籤的內容（例如任務頁的「資格」） */
export const fact = (page: Page, label: string) =>
  page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");
