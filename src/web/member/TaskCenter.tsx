import { placements } from "../../shared/campaign";
import { api, type MemberCampaign } from "../api";
import { Alert, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { Recommendations, useRecommendations } from "./Recommendations";

export function TaskCenter() {
  const home = useLoad(() => api<{ campaigns: MemberCampaign[] }>("/member/home"), []);
  const recommendations = useRecommendations();
  // 推薦區已列出的任務不在「其他活動」重複出現；置頂是版位，照常顯示。推薦失敗時清單完整列出。
  const recommended = new Set(recommendations.data?.tasks.map((t) => t.id) ?? []);
  // 推薦還沒有結果前先不列「其他活動」，避免任務先出現又消失
  const settled = recommendations.data !== null || recommendations.error !== null;
  const all = home.data?.campaigns ?? [];
  const pinned = all.filter((c) => c.placement === "task-center-top");
  const rest = all.filter((c) => c.placement !== "task-center-top" && !recommended.has(c.id));
  return (
    <Stack gap={16}>
      <h1>任務中心</h1>
      <Recommendations recommendations={recommendations} />
      <section aria-labelledby="general-title">
        <Stack>
          <h2 id="general-title">一般任務清單</h2>
          {home.error && <Alert tone="danger">{home.error}</Alert>}
          <h3>{placements["task-center-top"]}</h3>
          {home.data && pinned.length === 0 && <Muted>目前沒有置頂活動。</Muted>}
          {pinned.map((c) => <CampaignCard key={c.id} campaign={c} featured inTaskCenter />)}
          <h3>其他活動</h3>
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
