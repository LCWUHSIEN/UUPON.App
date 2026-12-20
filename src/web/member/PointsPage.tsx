import { Link } from "react-router-dom";
import type { PointSummary } from "../../shared/points";
import { api } from "../api";
import { Alert, Card, Muted, Stack, Table } from "../ui";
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
      <Link to="/">返回首頁</Link>
      <h1>點數</h1>
      <Card><p>點數餘額 {balance} 點</p></Card>
      <Card>
        <h2>點數取得紀錄</h2>
        {earned.length === 0 ? <Muted>目前沒有點數取得紀錄。</Muted> : (
          <Table head={["時間", "活動", "點數"]}>
            {earned.map(({ id, campaignName, delta, at }) => (
              <tr key={id}>
                <td>{at.replace("T", " ")}</td>
                <td>{campaignName ?? "—"}</td>
                <td>+{delta} 點</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card>
        <h2>點數扣除紀錄</h2>
        {spent.length === 0 ? <Muted>目前沒有點數扣除紀錄。</Muted> : (
          <Table head={["時間", "項目", "點數"]}>
            {spent.map(({ id, sourceLabel, delta, at }) => (
              <tr key={id}>
                <td>{at.replace("T", " ")}</td>
                <td>{sourceLabel ?? "—"}</td>
                <td>{delta} 點</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </Stack>
  );
}
