import type { Violation } from "../shared/campaign";

/** 帶 HTTP 狀態碼的錯誤；由 app.onError 轉成 JSON 回應。 */
export class HttpError extends Error {
  constructor(
    readonly status: 403 | 404 | 409 | 422 | 503,
    message: string,
    readonly violations: Violation[] = [],
  ) {
    super(message);
  }
}
