import type { SearchIntent } from "../../shared/search";

/** 用文字說明 AI 對問句的理解 */
export function intentText(intent: SearchIntent): string {
  const parts = [
    intent.category && `類別「${intent.category}」`,
    intent.keywords.length > 0 && `關鍵字「${intent.keywords.join("、")}」`,
  ].filter(Boolean);
  return parts.join(" · ");
}
