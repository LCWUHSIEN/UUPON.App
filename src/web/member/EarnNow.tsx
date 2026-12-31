import { useState } from "react";
import { checkInExhaustedMessage } from "../../shared/check-in";
import { api, type MemberCampaign } from "../api";
import { Alert, Button, campaignImage, EarnList, EarnRow, Heading, Points, Stack } from "../ui";
import { claimReadyReward, readyRewardText, useCheckInAndGift } from "./ReadyRewards";
import birthdayImage from "./images/birthday.webp";
import checkInImage from "./images/check-in.webp";

export type EasyTask = MemberCampaign & { questionCount: number };
type Kind = "birthday-gift" | "check-in";

/** 首頁的立即累點（ADR 0038）：可領的生日禮、系統挑的任務、每日簽到。tasks 還沒載入時傳 undefined。 */
export function EarnNow({ tasks, onEarned }: { tasks: EasyTask[] | undefined; onEarned: () => void }) {
  const { gift, checkIn, reload } = useCheckInAndGift();
  const [claimed, setClaimed] = useState(false);
  const [pending, setPending] = useState<Kind>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function claim(kind: Kind) {
    setPending(kind);
    setMessage("");
    setError("");
    try {
      const result = await claimReadyReward(kind);
      if (kind === "birthday-gift") setClaimed(true);
      setMessage(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "領取失敗，請稍後再試");
    }
    setPending(undefined);
    reload();
    onEarned();
  }

  const action = (kind: Kind, label: string, disabled = false) => (
    <Button variant="primary" disabled={disabled || pending !== undefined} onClick={() => void claim(kind)}>
      {pending === kind ? readyRewardText[kind].working : label}
    </Button>
  );

  return (
    <section aria-labelledby="earn-title">
      <Stack>
        <Heading level={2} id="earn-title">立即累點</Heading>
        {message && <Alert tone="ok">{message}</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        <EarnList>
          {gift && !gift.rejection && !claimed && (
            <EarnRow testId="earn-birthday" image={birthdayImage} title={readyRewardText["birthday-gift"].title}
              note={gift.expiresOn && `${gift.expiresOn} 截止`} points={<Points>+{gift.points} 點</Points>}
              action={action("birthday-gift", readyRewardText["birthday-gift"].action)} />
          )}
          {tasks?.map((t) => (
            <EarnRow key={t.id} testId={`earn-${t.id}`} image={campaignImage(t.id, t.photoUrl, t.brand.photoUrl, t.brand.category.id)} title={t.name} to={`/tasks/${encodeURIComponent(t.id)}`}
              note={`${t.questionCount} 題問卷`} points={<Points>+{t.reward} 點</Points>} />
          ))}
          {tasks?.length === 0 && <EarnRow title="看看其他活動" note="容易的問卷都做完了" to="/tasks" />}
          {checkIn && (
            <EarnRow testId="earn-check-in" image={checkInImage} title={readyRewardText["check-in"].title}
              note={checkIn.exhausted ? checkInExhaustedMessage
                : `已簽到 ${checkIn.days}／${checkIn.requiredDays} 天，集滿送 ${checkIn.points} 點`}
              action={action("check-in", checkIn.checkedToday ? "今天已簽到" : readyRewardText["check-in"].action, checkIn.checkedToday || checkIn.exhausted)} />
          )}
        </EarnList>
      </Stack>
    </section>
  );
}
