import { placements } from "../../shared/campaign";
import { api, type MemberCampaign } from "../api";
import { Alert, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { Recommendations } from "./Recommendations";

export function TaskCenter() {
  const home = useLoad(() => api<{ campaigns: MemberCampaign[] }>("/member/home"), []);
  const all = home.data?.campaigns ?? [];
  const pinned = all.filter((c) => c.placement === "task-center-top");
  const rest = all.filter((c) => c.placement !== "task-center-top");
  return (
    <Stack gap={16}>
      <h1>任務中心</h1>
      <Recommendations />
      {home.error && <Alert tone="danger">{home.error}</Alert>}
      <section aria-labelledby="pinned-title">
        <Stack>
          <h2 id="pinned-title">{placements["task-center-top"]}</h2>
          {home.data && pinned.length === 0 && <Muted>目前沒有置頂活動。</Muted>}
          {pinned.map((c) => <CampaignCard key={c.id} campaign={c} featured inTaskCenter />)}
        </Stack>
      </section>
      <section aria-labelledby="all-title">
        <Stack>
          <h2 id="all-title">一般任務清單</h2>
          {home.data && rest.length === 0 && <Muted>目前沒有其他活動。</Muted>}
          {rest.map((c) => <CampaignCard key={c.id} campaign={c} inTaskCenter />)}
        </Stack>
      </section>
    </Stack>
  );
}
