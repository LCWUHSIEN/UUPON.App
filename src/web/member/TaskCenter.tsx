import { placements } from "../../shared/campaign";
import { Link } from "react-router-dom";
import { api, type CompletedTask, type MemberCampaign } from "../api";
import { Alert, Heading, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { Recommendations, useRecommendations } from "./Recommendations";

export function TaskCenter() {
  const home = useLoad(() => api<{ campaigns: MemberCampaign[] }>("/member/home"), []);
  const completed = useLoad(() => api<{ tasks: CompletedTask[] }>("/member/completed-tasks"), []);
  const recommendations = useRecommendations();
  // 已完成的任務移到「已完成的任務」頁；已完成清單還沒載入前先不列，避免任務先出現又消失
  const done = new Set(completed.data?.tasks.map((t) => t.id) ?? []);
  const loaded = completed.data !== null || completed.error !== null;
  // 推薦區已列出的任務不在「其他活動」重複出現；置頂是版位，照常顯示。推薦失敗時清單完整列出。
  const recommended = new Set(recommendations.data?.tasks.map((t) => t.id) ?? []);
  // 推薦還沒有結果前先不列「其他活動」，避免任務先出現又消失
  const settled = loaded && (recommendations.data !== null || recommendations.error !== null);
  const all = loaded ? (home.data?.campaigns ?? []).filter((c) => !done.has(c.id)) : [];
  const pinned = all.filter((c) => c.placement === "task-center-top");
  const rest = all.filter((c) => c.placement !== "task-center-top" && !recommended.has(c.id));
  return (
    <Stack gap={16}>
      <Heading level={1}>任務中心</Heading>
      <Link to="/tasks/completed">已完成的任務</Link>
      <Recommendations recommendations={recommendations} />
      <section aria-labelledby="general-title">
        <Stack>
          <Heading level={2} id="general-title">一般任務清單</Heading>
          {home.error && <Alert tone="danger">{home.error}</Alert>}
          {completed.error && <Alert tone="warn">無法確認哪些任務已完成，清單可能包含已完成的任務。</Alert>}
          <Heading level={3}>{placements["task-center-top"]}</Heading>
          {home.data && loaded && pinned.length === 0 && <Muted>目前沒有置頂活動。</Muted>}
          {pinned.map((c) => <CampaignCard key={c.id} campaign={c} featured inTaskCenter />)}
          <Heading level={3}>其他活動</Heading>
          {!settled && <Muted>載入中…</Muted>}
          {settled && home.data && rest.length === 0 && (
            <Muted>{recommended.size > 0 ? "其他活動都已列在上方的推薦中。" : "目前沒有其他活動。"}</Muted>
          )}
          {settled && rest.map((c) => <CampaignCard key={c.id} campaign={c} inTaskCenter />)}
        </Stack>
      </section>
    </Stack>
  );
}
