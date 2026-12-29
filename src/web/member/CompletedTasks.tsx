import { api, type CompletedTask } from "../api";
import { Alert, BackLink, ButtonLink, Card, Empty, Grid, Heading, Loading, Muted, Points, Row, Stack, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { TaskBadge } from "./TaskBadge";

/** 已完成的任務：最近完成的在前，完成時間是實際時間 */
export function CompletedTasks() {
  const completed = useLoad(() => api<{ tasks: CompletedTask[] }>("/member/completed-tasks"), []);
  const tasks = completed.data?.tasks ?? [];
  return (
    <Stack gap={16}>
      <BackLink to="/me">返回個人</BackLink>
      <Heading level={1}>已完成的任務</Heading>
      {completed.error && <Alert tone="danger">{completed.error}</Alert>}
      {!completed.data && !completed.error && <Loading />}
      {completed.data && tasks.length === 0 && (
        <Empty title="還沒有完成的任務。" action={<ButtonLink to="/surveys">去填問卷</ButtonLink>} />
      )}
      {tasks.length > 0 && (
        <Grid>
          {tasks.map((t) => (
            <Card key={t.id} testId={`completed-${t.id}`}>
              <Stack gap={8}>
                <Row align="between">
                  <TaskBadge templateId={t.templateId} />
                  <Points>+{t.pointsEarned} 點</Points>
                </Row>
                <Heading level={2}>{t.name}</Heading>
                <Muted>完成於 {t.completedAt.slice(0, 16).replace("T", " ")}</Muted>
                <Row>
                  <TextLink to={`/brands/${encodeURIComponent(t.brand.id)}`}>{t.brand.name}</TextLink>
                  <Muted>{t.brand.category.name}</Muted>
                </Row>
              </Stack>
            </Card>
          ))}
        </Grid>
      )}
    </Stack>
  );
}
