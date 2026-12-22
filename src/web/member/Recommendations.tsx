import type { RecommendedTask } from "../../shared/recommendation";
import { taskDecisionLabels } from "../../shared/task-verification";
import { api } from "../api";
import { Alert, Badge, Card, Heading, Muted, Row, Stack, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { Interests } from "./Interests";
import { kindOf, type TaskKind } from "./taskKind";

interface RecommendationsResponse {
  ai: { provider: string; simulated: boolean };
  interests: { id: string; name: string }[];
  tasks: RecommendedTask[];
}

function RecommendedCard({ task }: { task: RecommendedTask }) {
  return (
    <Card testId={`recommendation-${task.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone="primary">{task.brand.category}</Badge>
          {task.matched && <Badge tone="ok">符合你的興趣</Badge>}
          <Muted>{task.brand.name}</Muted>
        </Row>
        <Heading level={3}>{task.name}</Heading>
        <Muted>資格：{taskDecisionLabels[task.eligibility]}</Muted>
        <Muted>條件：{task.requirement}</Muted>
        <Row>
          <Badge tone="ok">+{task.reward} 點</Badge>
          <TextLink to={`/tasks/${encodeURIComponent(task.id)}`}>查看任務</TextLink>
        </Row>
      </Stack>
    </Card>
  );
}

/** 推薦結果由任務清單讀取，讓一般任務清單知道哪些任務已經推薦過。 */
export const useRecommendations = () => useLoad(() => api<RecommendationsResponse>("/member/recommendations"), []);

/** 任務推薦：會員選擇興趣，看到依興趣排序、且可以參與的任務。活動與 U 問卷共用同一份排序，各自只顯示自己那一類。推薦失敗時提示改看一般任務清單。 */
export function Recommendations({ recommendations, kind }: {
  recommendations: ReturnType<typeof useRecommendations>;
  kind: TaskKind;
}) {
  const data = recommendations.data;
  const tasks = data?.tasks.filter((t) => kindOf(t.isSurvey) === kind) ?? [];
  return (
    <section aria-labelledby="recommend-title">
      <Stack>
        <Heading level={2} id="recommend-title">為你推薦</Heading>
        {data && (
          <Alert tone="warn">
            {data.ai.simulated
              ? "目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效。"
              : "由 AI 產生，請確認內容。AI 只負責排序，能不能參加由平台規則判定。"}
          </Alert>
        )}
        <Interests onSaved={recommendations.reload} />
        {recommendations.error && <Alert tone="warn">{recommendations.error}</Alert>}
        {data && data.interests.length === 0 && <Muted>選擇興趣後，符合興趣的任務會排在前面。</Muted>}
        {data && tasks.length === 0 && <Muted>目前沒有可以參與的任務。</Muted>}
        {tasks.map((t) => <RecommendedCard key={t.id} task={t} />)}
      </Stack>
    </section>
  );
}
