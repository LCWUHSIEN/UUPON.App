import type { z } from "zod";
import { issueReasons, type AiFailureReason, type IssueSource } from "../../shared/system-issues";
import type { Db } from "../db";
import { HttpError } from "../errors";
import { recordIssue } from "../operations";

/** 已知原因的 AI 失敗。detail 只給工程人員看，不可以放會員輸入的內容。 */
export class AiError extends Error {
  constructor(readonly reason: AiFailureReason, detail: string) {
    super(detail);
  }
}

export const simulatedFailure = () => new AiError("simulated", "展示控制的「模擬 AI 失敗」已開啟，沒有呼叫 AI");

/** AI 輸出不符合格式：只列出欄位與檢查項目，不附上輸出內容 */
export const invalidOutput = (error: z.ZodError) =>
  new AiError("invalid-output", error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "（整體）"}：${i.code}`).join("；"));

/** 記下 AI 失敗的原因，再回 503。reasonFor 為 admin 時訊息附上原因；會員只看到退路提示。 */
export function failAi(db: Db, error: unknown, context: {
  source: IssueSource; provider: string; message: string; reasonFor: "admin" | "member";
}): never {
  const reason = error instanceof AiError ? error.reason : "unknown";
  recordIssue(db, { source: context.source, reason, provider: context.provider, detail: error instanceof Error ? error.message : String(error) });
  const message = context.reasonFor === "admin" ? `${context.message}原因：${issueReasons[reason].label}。` : context.message;
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}
