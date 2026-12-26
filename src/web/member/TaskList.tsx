import { placements } from "../../shared/campaign";
import { api, type CompletedTask, type MemberCampaign } from "../api";
import { Alert, ButtonLink, Empty, Grid, Heading, Loading, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { recommendedFor, Recommendations, useRecommendations } from "./Recommendations";
import { taskKindOf, taskKinds, withVerb, type TaskKind } from "./taskKind";

/** 任務清單。活動與 U 問卷用同一個元件，各自只列自己那一類的任務。 */
export function TaskList({ kind }: { kind: TaskKind }) {
  const restTitle = kind === "survey" ? "其他問卷" : "其他活動";
  const home = useLoad(() => api<{ campaigns: MemberCampaign[] }>("/member/home"), []);
  const completed = useLoad(() => api<{ tasks: CompletedTask[] }>("/member/completed-tasks"), []);
  const recommendations = useRecommendations();
  // 已完成的任務移到「已完成的任務」頁；已完成清單還沒載入前先不列，避免任務先出現又消失
  const done = new Set(completed.data?.tasks.map((t) => t.id) ?? []);
  const loaded = completed.data !== null || completed.error !== null;
  // 推薦區已列出的任務不在下方的列表置頂與其他活動（U 問卷是「其他問卷」）重複出現。推薦失敗時清單完整列出。
  const recommended = new Set(recommendedFor(kind, recommendations.data).map((t) => t.id));
  // 推薦還沒有結果前先不列下方清單，避免任務先出現又消失
  const settled = loaded && (recommendations.data !== null || recommendations.error !== null);
  const all = loaded ? (home.data?.campaigns ?? []).filter((c) => taskKindOf(c.templateId) === kind && !done.has(c.id)) : [];
  const pinned = all.filter((c) => c.placement === "task-center-top");
  const pinnedLeft = pinned.filter((c) => !recommended.has(c.id));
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
  return (
    <Stack gap={16}>
      <Heading level={1}>{taskKinds[kind].name}</Heading>
      <Recommendations recommendations={recommendations} kind={kind} campaigns={home.data?.campaigns ?? []} />
      <section aria-labelledby="general-title">
        <Stack>
          <Heading level={2} id="general-title">一般任務清單</Heading>
          {home.error && <Alert tone="danger">{home.error}</Alert>}
          {completed.error && <Alert tone="warn">無法確認哪些任務已完成，清單可能包含已完成的任務。</Alert>}
          <Heading level={3}>{placements["task-center-top"]}</Heading>
          {settled && home.data && pinnedLeft.length === 0 && (
            <Muted>{pinned.length > 0 ? "置頂的項目都已列在上方的推薦中。" : "目前沒有置頂的項目。"}</Muted>
          )}
          {settled && pinnedLeft.length > 0 && <Grid>{pinnedLeft.map((c) => <CampaignCard key={c.id} campaign={c} compact featured />)}</Grid>}
          <Heading level={3}>{restTitle}</Heading>
          {!settled && <Loading />}
          {settled && home.data && rest.length === 0 && (
            <Muted>{all.some((c) => c.placement !== "task-center-top" && recommended.has(c.id)) ? `${restTitle}都已列在上方的推薦中。` : `目前沒有${restTitle}。`}</Muted>
          )}
          {settled && rest.length > 0 && <Grid>{rest.map((c) => <CampaignCard key={c.id} campaign={c} compact />)}</Grid>}
        </Stack>
      </section>
    </Stack>
  );
}
