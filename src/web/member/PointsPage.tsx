import type { PointSummary, PointTransaction } from "../../shared/points";
import { api } from "../api";
import { Alert, Card, Heading, Loading, Muted, Points, RecordList, RecordRow, Stack, Text, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { TaskBadge } from "./TaskBadge";

function Records({ title, empty, items }: { title: string; empty: string; items: PointTransaction[] }) {
  return (
    <Card>
      <Heading level={2}>{title}</Heading>
      {items.length === 0 ? <Muted>{empty}</Muted> : (
        <RecordList>
          {items.map(({ id, templateId, campaignName, sourceLabel, delta, at }) => (
            <RecordRow key={id} end={<Points>{delta > 0 ? "+" : ""}{delta} 點</Points>}>
              {templateId && <TaskBadge templateId={templateId} />}
              <strong>{campaignName ?? sourceLabel ?? "—"}</strong>
              <Muted>{at.replace("T", " ")}</Muted>
            </RecordRow>
          ))}
        </RecordList>
      )}
    </Card>
  );
}

export function PointsPage() {
  const points = useLoad(() => api<PointSummary>("/member/points"), []);
  if (points.error) return <Alert tone="danger">{points.error}</Alert>;
  const transactions = points.data?.transactions ?? [];
  return (
    <Stack gap={16}>
      <TextLink to="/me">返回個人</TextLink>
      <Heading level={1}>點數</Heading>
      <Card balance><Text>點數餘額 <Points size="lg">{points.data?.balance ?? "…"} 點</Points></Text></Card>
      {!points.data ? <Loading /> : (
        <>
          <Records title="點數取得紀錄" empty="目前沒有點數取得紀錄。" items={transactions.filter(({ delta }) => delta > 0)} />
          <Records title="點數扣除紀錄" empty="目前沒有點數扣除紀錄。" items={transactions.filter(({ delta }) => delta < 0)} />
        </>
      )}
    </Stack>
  );
}
