import { useState } from "react";
import type { BirthdayGift } from "../../shared/birthday";
import { api } from "../api";
import { Alert, Button, Card, Heading, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { claimReadyReward } from "./ReadyRewards";

/** 「個人」的生日禮：生日當月直接領取，不換頁。領取後留下結果，下次進來就不顯示。 */
export function BirthdayCard({ onEarned }: { onEarned: () => void }) {
  // 讀取失敗時不顯示，仍可從通知進入
  const { data, reload } = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const gift = data?.gift;
  const claimable = gift && !gift.rejection && !message;

  async function claim() {
    setPending(true);
    setError("");
    try {
      setMessage(await claimReadyReward("birthday-gift"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "領取失敗，請稍後再試");
    }
    setPending(false);
    onEarned();
    reload();
  }

  if (!claimable && !message && !error) return null;
  return (
    <Card testId="birthday-card">
      <Stack gap={message || error ? 8 : 4}>
        <Row align="between">
          <Heading level={2}>生日禮</Heading>
          {claimable && <Button variant="primary" disabled={pending} onClick={() => void claim()}>{pending ? "領取中…" : `領取 ${gift.points} 點`}</Button>}
        </Row>
        {claimable && <Muted>生日快樂！{gift.expiresOn}（含當日）前可以領取，每年一次。</Muted>}
        {message && <Alert tone="ok">{message}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
      </Stack>
    </Card>
  );
}
