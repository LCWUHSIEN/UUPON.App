import type { RecommendedTask } from "../../shared/recommendation";
import { taskDecisionLabels } from "../../shared/task-verification";
import { api, type MemberCampaign } from "../api";
import { Alert, Grid, Heading, Loading, Muted, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { Interests } from "./Interests";
import { kindOf, type TaskKind } from "./taskKind";

interface RecommendationsResponse {
  interests: { id: string; name: string }[];
  /** 會員有沒有可以參考的使用紀錄 */
  hasHabits: boolean;
  tasks: RecommendedTask[];
}

/** 推薦結果由任務清單讀取，讓一般任務清單知道哪些任務已經推薦過。 */
export const useRecommendations = () => useLoad(() => api<RecommendationsResponse>("/member/recommendations"), []);

/**
 * 這一頁要推薦的任務。活動與 U 問卷共用同一份排序，各自只看自己那一類。
 * 有符合興趣或使用習慣的就只推薦這些，其他的留在一般任務清單；都沒有時推薦全部。
 */
export function recommendedFor(kind: TaskKind, data: RecommendationsResponse | null) {
  const tasks = data?.tasks.filter((t) => kindOf(t.isSurvey) === kind) ?? [];
  const suited = tasks.filter((t) => t.reasons.length > 0);
  return { tasks: suited.length > 0 ? suited : tasks, personalized: suited.length > 0 };
}

/** 任務推薦：依會員的興趣與使用習慣，列出可以參與的任務與推薦原因。推薦失敗時提示改看一般任務清單。 */
export function Recommendations({ recommendations, kind, campaigns }: {
  recommendations: ReturnType<typeof useRecommendations>;
  kind: TaskKind;
  campaigns: MemberCampaign[];
}) {
  const data = recommendations.data;
  const { tasks, personalized } = recommendedFor(kind, data);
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
            {data.interests.length > 0 || data.hasHabits
              ? "依你選的興趣，以及最近完成任務、兌換與使用票券的紀錄排序。"
              : "選擇興趣，或完成任務、兌換商品後，會依你的習慣推薦。"}
          </Muted>
        )}
        <Interests onSaved={recommendations.reload} />
        {recommendations.error && <Alert tone="warn">推薦暫時無法提供，以下為一般任務清單。</Alert>}
        {!data && !recommendations.error && <Loading />}
        {data && (data.interests.length > 0 || data.hasHabits) && !personalized && tasks.length > 0 && (
          <Muted>目前沒有符合興趣或習慣的任務，以下是所有可以參與的任務。</Muted>
        )}
        {data && tasks.length === 0 && <Muted>目前沒有可以參與的任務。</Muted>}
        {cards.length > 0 && (
          <Grid>
            {cards.map(({ task, campaign }) => (
              <CampaignCard key={task.id} campaign={campaign} testId={`recommendation-${task.id}`}
                details={
                  <>
                    {task.reasons.map((reason) => <Text key={reason}>{reason}</Text>)}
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
