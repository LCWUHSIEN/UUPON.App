import type { BirthdayGift } from "../../shared/birthday";
import type { CheckIn } from "../../shared/check-in";
import { readyRewards, type ReadyReward } from "../../shared/ready-rewards";
import { api } from "../api";
import { ButtonLink, Card, Heading, Muted, Points, RecordList, RecordRow, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";

/** 每一項的文字與去處；領取與簽到都在原本的頁面完成 */
export const readyRewardText: Record<ReadyReward["kind"], { title: string; action: string; verb: string; to: string }> = {
  "birthday-gift": { title: "生日禮", action: "領取", verb: "領生日禮", to: "/birthday" },
  "check-in": { title: "每日簽到", action: "簽到", verb: "完成簽到", to: "/me" },
};

/** 讀取失敗時當作沒有，不影響頁面其他內容 */
export function useReadyRewards() {
  const gift = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []).data?.gift;
  const checkIn = useLoad(() => api<{ checkIn: CheckIn }>("/member/check-in"), []).data?.checkIn;
  return readyRewards(gift, checkIn);
}

/** 首頁：今天做一個動作就能拿到的點數，沒有時不顯示 */
export function ReadyRewards() {
  const { rewards, total } = useReadyRewards();
  if (rewards.length === 0) return null;
  return (
    <Card testId="ready-rewards">
      <Stack gap={4}>
        <Heading level={2}>今天就能拿 {total} 點</Heading>
        <RecordList>
          {rewards.map((r) => {
            const { title, action, to } = readyRewardText[r.kind];
            return (
              <RecordRow key={r.kind} end={<Row gap={12}><Points>+{r.points}</Points><ButtonLink variant="primary" to={to}>{action}</ButtonLink></Row>}>
                <Text strong>{title}</Text>
                <Muted>{r.kind === "birthday-gift" ? r.expiresOn && `${r.expiresOn} 截止` : "再簽到 1 天就集滿"}</Muted>
              </RecordRow>
            );
          })}
        </RecordList>
      </Stack>
    </Card>
  );
}
