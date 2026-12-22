import type { PointSummary } from "../../shared/points";
import { api } from "../api";
import { Alert, Card, Heading, Muted, Stack, Table, TableCell, TableRow, Text, TextLink } from "../ui";
import { useLoad } from "../useLoad";

export function PointsPage() {
  const points = useLoad(() => api<PointSummary>("/member/points"), []);
  if (points.error) return <Alert tone="danger">{points.error}</Alert>;
  if (!points.data) return <Muted>載入中…</Muted>;

  const { balance, transactions } = points.data;
  const earned = transactions.filter(({ delta }) => delta > 0);
  const spent = transactions.filter(({ delta }) => delta < 0);
  return (
    <Stack gap={16}>
      <TextLink to="/me">返回我的</TextLink>
      <Heading level={1}>點數</Heading>
      <Card><Text>點數餘額 {balance} 點</Text></Card>
      <Card>
        <Heading level={2}>點數取得紀錄</Heading>
        {earned.length === 0 ? <Muted>目前沒有點數取得紀錄。</Muted> : (
          <Table head={["時間", "活動", "點數"]}>
            {earned.map(({ id, campaignName, delta, at }) => (
              <TableRow key={id}>
                <TableCell>{at.replace("T", " ")}</TableCell>
                <TableCell>{campaignName ?? "—"}</TableCell>
                <TableCell>+{delta} 點</TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Card>
      <Card>
        <Heading level={2}>點數扣除紀錄</Heading>
        {spent.length === 0 ? <Muted>目前沒有點數扣除紀錄。</Muted> : (
          <Table head={["時間", "項目", "點數"]}>
            {spent.map(({ id, sourceLabel, delta, at }) => (
              <TableRow key={id}>
                <TableCell>{at.replace("T", " ")}</TableCell>
                <TableCell>{sourceLabel ?? "—"}</TableCell>
                <TableCell>{delta} 點</TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Card>
    </Stack>
  );
}
