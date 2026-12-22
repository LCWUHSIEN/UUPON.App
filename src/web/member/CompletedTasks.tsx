import { Link } from "react-router-dom";
import { api, type CompletedTask } from "../api";
import { Alert, Badge, Card, Heading, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

/** 已完成的任務：最近完成的在前，完成時間是實際時間 */
export function CompletedTasks() {
  const completed = useLoad(() => api<{ tasks: CompletedTask[] }>("/member/completed-tasks"), []);
  return (
    <Stack gap={16}>
      <Link to="/tasks">← 任務中心</Link>
      <Heading level={1}>已完成的任務</Heading>
      {completed.error && <Alert tone="danger">{completed.error}</Alert>}
      {!completed.data && !completed.error && <Muted>載入中…</Muted>}
      {completed.data?.tasks.length === 0 && <Muted>還沒有完成的任務。</Muted>}
      {completed.data?.tasks.map((t) => (
        <Card key={t.id} testId={`completed-${t.id}`}>
          <Stack gap={6}>
            <Row>
              <Badge tone="primary">{t.brand.category.name}</Badge>
              <Link to={`/brands/${t.brand.id}`}>{t.brand.name}</Link>
            </Row>
            <Heading level={3}>{t.name}</Heading>
            <Row>
              <Badge tone="ok">+{t.pointsEarned} 點</Badge>
              <Muted>完成於 {t.completedAt.slice(0, 16).replace("T", " ")}</Muted>
            </Row>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
