import { useState, type ReactNode } from "react";
import { issueReasons } from "../shared/system-issues";
import { ApiError } from "./api";
import { Button, Fact, Facts, Modal, Row, Text } from "./ui";

export const isAiFailure = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.violations.some((v) => v.code === "ai-unavailable");

/** AI 失敗時跳出的視窗。管理端的回應帶有原因，會多顯示建議處理；其他錯誤不會打開。每次失敗跳出一次。 */
export function AiFailureDialog({ error, children }: {
  error: unknown;
  /** 「知道了」以外的按鈕 */
  children?: ReactNode;
}) {
  const [dismissed, setDismissed] = useState<unknown>(null);
  if (!isAiFailure(error)) return null;
  const close = () => setDismissed(error);
  return (
    <Modal title="AI 暫時無法使用" isOpen={error !== dismissed} onClose={close}>
      <Text>{error.message}</Text>
      {error.aiReason && <Facts><Fact label="建議處理">{issueReasons[error.aiReason].hint}</Fact></Facts>}
      <Row>
        {children}
        <Button variant={children ? "default" : "primary"} onClick={close}>知道了</Button>
      </Row>
    </Modal>
  );
}
