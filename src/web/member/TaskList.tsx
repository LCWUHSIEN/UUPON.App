import { useSearchParams } from "react-router-dom";
import { isDefaultSurveyList, listSurveys, readSurveyFilters, surveyFilterQuery } from "../../shared/survey-list";
import { api, type CompletedTask, type MemberCampaign } from "../api";
import { Alert, Button, ButtonLink, Empty, Grid, Heading, Loading, SceneNote, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { recommendedFor, Recommendations, useRecommendations } from "./Recommendations";
import { SurveyFilterBar } from "./SurveyFilterBar";
import { taskKindOf, taskKinds, withVerb, type TaskKind } from "./taskKind";

/** 任務清單。活動與 U 問卷用同一個元件，各自只列自己那一類的任務。 */
export function TaskList({ kind }: { kind: TaskKind }) {
  const [params, setParams] = useSearchParams();
  const home = useLoad(() => api<{ campaigns: MemberCampaign[] }>("/member/home"), []);
  const completed = useLoad(() => api<{ tasks: CompletedTask[] }>("/member/completed-tasks"), []);
  const recommendations = useRecommendations();
  // 已完成的任務移到「已完成的任務」頁；已完成清單還沒載入前先不列，避免任務先出現又消失
  const done = new Set(completed.data?.tasks.map((t) => t.id) ?? []);
  const loaded = completed.data !== null || completed.error !== null;
  // 推薦區已列出的任務不在下方的「精選」（列表置頂）與「更多任務」重複出現；沒有剩下的任務時不顯示那一區。推薦失敗時清單完整列出。
  const recommendedIds = recommendedFor(kind, recommendations.data).map((t) => t.id);
  const recommended = new Set(recommendedIds);
  // 推薦還沒有結果前先不列下方清單，避免任務先出現又消失
  const settled = loaded && (recommendations.data !== null || recommendations.error !== null);
  const ofKind = (home.data?.campaigns ?? []).filter((c) => taskKindOf(c.templateId) === kind);
  const all = loaded ? ofKind.filter((c) => !done.has(c.id)) : [];
  const pinnedLeft = all.filter((c) => c.placement === "task-center-top" && !recommended.has(c.id));
  const rest = all.filter((c) => c.placement !== "task-center-top" && !recommended.has(c.id));
  if (settled && home.data && all.length === 0 && !completed.error) {
    const other = kind === "survey" ? "activity" : "survey";
    return (
      <Stack gap={16}>
        <Heading level={1}>{taskKinds[kind].name}</Heading>
        <Empty title={kind === "survey" ? "目前沒有可以填的問卷。" : "目前沒有可以參加的活動。"} description="完成的任務可以在「個人」查看。"
          action={<ButtonLink variant="primary" to={taskKinds[other].path}>{withVerb("看看", other)}</ButtonLink>} />
      </Stack>
    );
  }
  const filters = readSurveyFilters(params);
  const filterBar = kind === "survey" && home.data && (
    <SurveyFilterBar surveys={ofKind} filters={filters} onChange={(next) => setParams(surveyFilterQuery(next), { replace: true })} />
  );
  if (kind === "survey" && !isDefaultSurveyList(filters)) {
    const shown = listSurveys(all, filters, recommendedIds);
    return (
      <Stack gap={16}>
        <Heading level={1}>{taskKinds[kind].name}</Heading>
        {filterBar}
        {home.error && <Alert tone="danger">{home.error}</Alert>}
        {completed.error && <Alert tone="warn">無法確認哪些任務已完成，清單可能包含已完成的任務。</Alert>}
        {!home.error && !(settled && home.data) && <Loading />}
        {settled && home.data && (shown.length > 0 ? (
          <section aria-label="問卷清單">
            <Stack>
              <SceneNote>共 {shown.length} 份問卷</SceneNote>
              <Grid>{shown.map((c) => <CampaignCard key={c.id} campaign={c} compact query={surveyFilterQuery(filters)} />)}</Grid>
            </Stack>
          </section>
        ) : (
          <Empty title="沒有符合條件的問卷。" description="這個品牌或類別目前沒有問卷，或是你都填完了。"
            action={<Button onClick={() => setParams("", { replace: true })}>清除條件</Button>} />
        ))}
      </Stack>
    );
  }
  return (
    <Stack gap={16}>
      <Heading level={1}>{taskKinds[kind].name}</Heading>
      {filterBar}
      <Recommendations recommendations={recommendations} kind={kind} campaigns={home.data?.campaigns ?? []} />
      {home.error && <Alert tone="danger">{home.error}</Alert>}
      {completed.error && <Alert tone="warn">無法確認哪些任務已完成，清單可能包含已完成的任務。</Alert>}
      {!settled && <Loading />}
      {settled && pinnedLeft.length > 0 && (
        <section aria-labelledby="pinned-title">
          <Stack>
            <Heading level={2} id="pinned-title">精選</Heading>
            <Grid>{pinnedLeft.map((c) => <CampaignCard key={c.id} campaign={c} compact />)}</Grid>
          </Stack>
        </section>
      )}
      {settled && rest.length > 0 && (
        <section aria-labelledby="more-title">
          <Stack>
            <Heading level={2} id="more-title">{kind === "survey" ? "更多問卷" : "更多任務"}</Heading>
            <Grid>{rest.map((c) => <CampaignCard key={c.id} campaign={c} compact />)}</Grid>
          </Stack>
        </section>
      )}
    </Stack>
  );
}
