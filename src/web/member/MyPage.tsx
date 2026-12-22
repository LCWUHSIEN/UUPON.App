import { api } from "../api";
import { Alert, Card, Heading, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { Interests } from "./Interests";
import { PointsBalance } from "./PointsBalance";

/** 我的：票券、點數紀錄、已完成的任務與興趣設定的入口 */
export function MyPage() {
  const points = useLoad(() => api<{ balance: number }>("/member/points"), []);
  return (
    <Stack gap={16}>
      <Heading level={1}>我的</Heading>
      {points.error && <Alert tone="danger">{points.error}</Alert>}
      {points.data && <PointsBalance balance={points.data.balance} />}
      <Card to="/tickets" label="我的票券">
        <Stack gap={4}>
          <Heading level={2}>我的票券</Heading>
          <Muted>查看票券、適用門市與門市資訊。</Muted>
        </Stack>
      </Card>
      <Card to="/tasks/completed" label="已完成的任務">
        <Stack gap={4}>
          <Heading level={2}>已完成的任務</Heading>
          <Muted>查看完成時間與取得的點數。</Muted>
        </Stack>
      </Card>
      <section aria-labelledby="interests-title">
        <Stack>
          <Heading level={2} id="interests-title">興趣設定</Heading>
          <Interests />
        </Stack>
      </section>
    </Stack>
  );
}
