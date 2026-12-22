import type { RecommendedTask } from "../../shared/recommendation";
import { taskDecisionLabels } from "../../shared/task-verification";
import { api, type MemberCampaign } from "../api";
import { Alert, Grid, Heading, Loading, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { Interests } from "./Interests";
import { kindOf, type TaskKind } from "./taskKind";

interface RecommendationsResponse {
  ai: { provider: string; simulated: boolean };
  interests: { id: string; name: string }[];
  tasks: RecommendedTask[];
}

/** 推薦結果由任務清單讀取，讓一般任務清單知道哪些任務已經推薦過。 */
export const useRecommendations = () => useLoad(() => api<RecommendationsResponse>("/member/recommendations"), []);

/**
 * 這一頁要推薦的任務。活動與 U 問卷共用同一份排序，各自只看自己那一類。
 * 有符合興趣的就只推薦符合的，其他的留在一般任務清單；沒選興趣或沒有符合的，推薦全部。
 */
export function recommendedFor(kind: TaskKind, data: RecommendationsResponse | null) {
  const tasks = data?.tasks.filter((t) => kindOf(t.isSurvey) === kind) ?? [];
  const matched = tasks.filter((t) => t.matched);
  return { tasks: matched.length > 0 ? matched : tasks, matchesInterests: matched.length > 0 };
}

/** 任務推薦：會員選擇興趣，看到符合興趣、且可以參與的任務。推薦失敗時提示改看一般任務清單。 */
export function Recommendations({ recommendations, kind, campaigns }: {
  recommendations: ReturnType<typeof useRecommendations>;
  kind: TaskKind;
  campaigns: MemberCampaign[];
}) {
  const data = recommendations.data;
  const { tasks, matchesInterests } = recommendedFor(kind, data);
  const cards = tasks.flatMap((task) => {
    const campaign = campaigns.find((c) => c.id === task.id);
    return campaign ? [{ task, campaign }] : [];
  });
  return (
    <section aria-labelledby="recommend-title">
      <Stack>
        <Heading level={2} id="recommend-title">為你推薦</Heading>
        {data && (
          <Muted>
            {data.ai.simulated
              ? "目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效。"
              : "由 AI 產生，請確認內容。AI 只負責排序，能不能參加由平台規則判定。"}
          </Muted>
        )}
        <Interests onSaved={recommendations.reload} />
        {recommendations.error && <Alert tone="warn">{recommendations.error}</Alert>}
        {!data && !recommendations.error && <Loading />}
        {data && data.interests.length > 0 && !matchesInterests && tasks.length > 0 && (
          <Muted>目前沒有符合興趣的任務，以下是所有可以參與的任務。</Muted>
        )}
        {data && tasks.length === 0 && <Muted>目前沒有可以參與的任務。</Muted>}
        {cards.length > 0 && (
          <Grid>
            {cards.map(({ task, campaign }) => (
              <CampaignCard key={task.id} campaign={campaign} testId={`recommendation-${task.id}`}
                details={
                  <>
                    <Muted>資格：{taskDecisionLabels[task.eligibility]}</Muted>
                    <Muted>條件：{task.requirement}</Muted>
                  </>
                } />
            ))}
          </Grid>
        )}
      </Stack>
    </section>
  );
}
