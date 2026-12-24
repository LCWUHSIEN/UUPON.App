import { useState } from "react";
import { taskDecisionLabels, type CheckInResult, type CheckInTaskDetail } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { Alert, Badge, Button, Card, Fact, Facts, Heading, Muted, Points, Row, Stack, Text, TextLink } from "../ui";
import { taskKinds, withVerb } from "./taskKind";

/** 每日簽到：一天簽到一次，集滿天數就領取點數 */
export function CheckInTask({ path, data, reload }: { path: string; data: CheckInTaskDetail; reload: () => void }) {
  const [result, setResult] = useState<CheckInResult>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const completion = result?.completion;
  const { dates, requiredDays, checkedToday, daysLeft, reachable } = result?.checkIn ?? data.checkIn;
  const eligibility = completion ? "already-claimed" : data.eligibility;
  const left = requiredDays - dates.length;

  async function submit() {
    setPending(true);
    setError("");
    try {
      setResult(await api<CheckInResult>(`${path}/check-in`, { method: "POST" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "簽到失敗，請稍後再試");
      if (err instanceof ApiError && err.status === 409) reload();
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap={16}>
      <TextLink to={taskKinds.activity.path}>{withVerb("返回", "activity")}</TextLink>
      <Heading level={1}>{data.name}</Heading>
      <Text>{data.copy}</Text>
      <Card>
        <Stack>
          <Facts>
            <Fact label="獎勵"><Points>{data.reward ?? "—"} 點</Points></Fact>
            <Fact label="完成條件">{data.requirement}</Fact>
            <Fact label="活動期間">{data.startDate} 至 {data.endDate}</Fact>
            <Fact label="資格">{taskDecisionLabels[eligibility]}</Fact>
            <Fact label="簽到進度">{dates.length} / {requiredDays} 天</Fact>
          </Facts>
          {dates.length > 0 && (
            <Row>{dates.map((date) => <Badge key={date} tone="ok">{`✓ ${date.slice(5).replace("-", "/")}`}</Badge>)}</Row>
          )}
          {completion && <Alert tone="ok">簽到集滿 {requiredDays} 天，已取得 {completion.transaction.delta} 點，點數餘額 {completion.balance} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {eligibility === "eligible" && (
            <>
              {!reachable && <Alert tone="warn">活動只剩 {daysLeft} 天可以簽到，已經無法集滿。</Alert>}
              <Button variant="primary" disabled={pending || checkedToday} onClick={() => void submit()}>
                {pending ? "簽到中…" : checkedToday ? "今天已簽到" : "今天簽到"}
              </Button>
              {reachable && <Muted>{checkedToday ? `再簽到 ${left} 天就能領取點數，明天再來。` : left === 1 ? "今天簽到就能領取點數。" : `還差 ${left} 天。`}</Muted>}
            </>
          )}
          <TextLink to="/points">查看點數取得紀錄</TextLink>
        </Stack>
      </Card>
    </Stack>
  );
}
