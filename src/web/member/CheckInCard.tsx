import { useState } from "react";
import { checkInExhaustedMessage, type CheckIn, type CheckInResult } from "../../shared/check-in";
import { api } from "../api";
import { Alert, Button, Card, Heading, Muted, Row, Stack, Stamps } from "../ui";
import { useLoad } from "../useLoad";

/** 每日簽到，首頁與個人共用。onEarned：集滿發點後，讓頁面重新讀取點數餘額。 */
export function CheckInCard({ onEarned }: { onEarned: () => void }) {
  const loaded = useLoad(() => api<{ checkIn: CheckIn }>("/member/check-in"), []);
  const [result, setResult] = useState<CheckInResult>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const checkIn = result?.checkIn ?? loaded.data?.checkIn;

  async function submit() {
    setPending(true);
    setError("");
    try {
      const next = await api<CheckInResult>("/member/check-in", { method: "POST" });
      setResult(next);
      if (next.earned > 0) onEarned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "簽到失敗，請稍後再試");
    } finally {
      setPending(false);
    }
  }

  if (loaded.error) return <Alert tone="danger">無法讀取簽到進度：{loaded.error}</Alert>;
  if (!checkIn) return null;
  const { days, requiredDays, points, checkedToday, exhausted } = checkIn;
  return (
    <Card testId="check-in">
      <Stack>
        <Row align="between">
          <Heading level={2}>每日簽到</Heading>
          <Button variant="primary" disabled={pending || checkedToday || exhausted} onClick={() => void submit()}>
            {pending ? "簽到中…" : checkedToday ? "今天已簽到" : "今天簽到"}
          </Button>
        </Row>
        <Stamps count={days} total={requiredDays} label={`已簽到 ${days} 天，共 ${requiredDays} 天`} />
        <Muted>{days < requiredDays
          ? `再簽到 ${requiredDays - days} 天送 ${points} 點，不必連續。`
          : `已集滿 ${requiredDays} 天，明天開始新的一輪。`}</Muted>
        {result && result.earned > 0 && <Alert tone="ok">簽到集滿，已取得 {result.earned} 點。</Alert>}
        {exhausted && <Alert tone="info">{checkInExhaustedMessage}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
      </Stack>
    </Card>
  );
}
