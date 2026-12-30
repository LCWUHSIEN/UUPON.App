import { useState } from "react";
import type { BirthdayGift } from "../../shared/birthday";
import type { CheckIn, CheckInResult } from "../../shared/check-in";
import { readyRewards, type ReadyReward } from "../../shared/ready-rewards";
import { api } from "../api";
import { Alert, Button, Card, Heading, Muted, Points, RecordList, RecordRow, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";

type Kind = ReadyReward["kind"];

/** 每一項的文字；兩項都可以在「個人」完成 */
export const readyRewardText: Record<Kind, { title: string; action: string; working: string; verb: string }> = {
  "birthday-gift": { title: "生日禮", action: "領取", working: "領取中…", verb: "領生日禮" },
  "check-in": { title: "每日簽到", action: "簽到", working: "簽到中…", verb: "完成簽到" },
};

/** 直接領取一項，回傳給會員看的結果；能不能領取由伺服器檢查 */
export async function claimReadyReward(kind: Kind): Promise<string> {
  if (kind === "birthday-gift") {
    const { gift } = await api<{ gift: BirthdayGift }>("/member/birthday-gift/claim", { method: "POST" });
    return `已領取生日禮，取得 ${gift.points} 點。`;
  }
  const { earned } = await api<CheckInResult>("/member/check-in", { method: "POST" });
  return earned > 0 ? `簽到集滿，取得 ${earned} 點。` : "今天已簽到。";
}

/** 讀取失敗時當作沒有，不影響頁面其他內容 */
export function useReadyRewards() {
  const gift = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []);
  const checkIn = useLoad(() => api<{ checkIn: CheckIn }>("/member/check-in"), []);
  return {
    ...readyRewards(gift.data?.gift, checkIn.data?.checkIn),
    reload: () => { gift.reload(); checkIn.reload(); },
  };
}

/** 首頁：今天做一個動作就能拿到的點數，直接領取與簽到，不換頁。都拿到後留下結果，下次進來就不顯示。 */
export function ReadyRewards({ onEarned }: { onEarned: () => void }) {
  const ready = useReadyRewards();
  const [claimed, setClaimed] = useState<Kind[]>([]);
  const [pending, setPending] = useState<Kind>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // 剛領到的先拿掉，不等重新讀取
  const rewards = ready.rewards.filter((r) => !claimed.includes(r.kind));
  const total = rewards.reduce((sum, r) => sum + r.points, 0);

  async function claim(kind: Kind) {
    setPending(kind);
    setMessage("");
    setError("");
    try {
      setMessage(await claimReadyReward(kind));
      setClaimed((kinds) => [...kinds, kind]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "領取失敗，請稍後再試");
    }
    setPending(undefined);
    onEarned();
    ready.reload();
  }

  if (rewards.length === 0 && !message && !error) return null;
  return (
    <Card testId="ready-rewards">
      <Stack gap={message || error ? 8 : 4}>
        <Heading level={2}>{total > 0 ? `今天就能拿 ${total} 點` : "今天的點數都拿到了"}</Heading>
        {message && <Alert tone="ok">{message}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {rewards.length > 0 && (
          <RecordList>
            {rewards.map((r) => {
              const { title, action, working } = readyRewardText[r.kind];
              return (
                <RecordRow key={r.kind} end={(
                  <Row gap={12}>
                    <Points>+{r.points}</Points>
                    <Button variant="primary" disabled={pending !== undefined} onClick={() => void claim(r.kind)}>{pending === r.kind ? working : action}</Button>
                  </Row>
                )}>
                  <Text strong>{title}</Text>
                  <Muted>{r.kind === "birthday-gift" ? r.expiresOn && `${r.expiresOn} 截止` : "再簽到 1 天就集滿"}</Muted>
                </RecordRow>
              );
            })}
          </RecordList>
        )}
      </Stack>
    </Card>
  );
}
