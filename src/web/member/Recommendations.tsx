import type { RecommendedTask } from "../../shared/recommendation";
import { taskDecisionLabels } from "../../shared/task-verification";
import { api, type MemberCampaign } from "../api";
import { Alert, Clamp, Grid, Heading, Loading, Muted, Stack, TextLink, WideOnly } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { kindOf, type TaskKind } from "./taskKind";

/** 推薦結果由任務清單讀取，讓一般任務清單知道哪些任務已經推薦過。每次進入頁面重新挑選。 */
export const useRecommendations = () => useLoad(() => api<{ tasks: RecommendedTask[] }>("/member/recommendations"), []);

/** 這一頁要推薦的任務。活動與 U 問卷各自只看自己那一類。 */
export const recommendedFor = (kind: TaskKind, data: { tasks: RecommendedTask[] } | null) =>
  data?.tasks.filter((t) => kindOf(t.isSurvey) === kind) ?? [];

/** 為你推薦：由系統隨機挑選，優先挑符合興趣與使用習慣的。興趣在「個人」設定。推薦失敗時提示改看一般任務清單。 */
export function Recommendations({ recommendations, kind, campaigns }: {
  recommendations: ReturnType<typeof useRecommendations>;
  kind: TaskKind;
  campaigns: MemberCampaign[];
}) {
  const data = recommendations.data;
  const tasks = recommendedFor(kind, data);
  const cards = tasks.flatMap((task) => {
    const campaign = campaigns.find((c) => c.id === task.id);
    return campaign ? [{ task, campaign }] : [];
  });
  return (
    <section aria-labelledby="recommend-title">
      <Stack>
        <Heading level={2} id="recommend-title">為你推薦</Heading>
        <Muted><TextLink to="/me">設定興趣</TextLink>，優先推薦你喜歡的類別。</Muted>
        {recommendations.error && <Alert tone="warn">推薦暫時無法提供，以下為一般任務清單。</Alert>}
        {!data && !recommendations.error && <Loading />}
        {data && tasks.length === 0 && <Muted>目前沒有可以參與的任務。</Muted>}
        {cards.length > 0 && (
          <Grid>
            {cards.map(({ task, campaign }) => (
              <CampaignCard key={task.id} campaign={campaign} compact testId={`recommendation-${task.id}`}
                details={
                  <>
                    <WideOnly><Muted>資格：{taskDecisionLabels[task.eligibility]}</Muted></WideOnly>
                    <Clamp><Muted>條件：{task.requirement}</Muted></Clamp>
                  </>
                } />
            ))}
          </Grid>
        )}
      </Stack>
    </section>
  );
}
