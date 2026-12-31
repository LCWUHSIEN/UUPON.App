import type { Violation } from "../shared/campaign";
import type { AiFailureReason } from "../shared/system-issues";

/** 帶 HTTP 狀態碼的錯誤；由 app.onError 轉成 JSON 回應。 */
export class HttpError extends Error {
  constructor(
    readonly status: 401 | 403 | 404 | 409 | 422 | 503,
    message: string,
    readonly violations: Violation[] = [],
    /** AI 失敗的原因，只給管理端 */
    readonly aiReason?: AiFailureReason,
  ) {
    super(message);
  }
}
