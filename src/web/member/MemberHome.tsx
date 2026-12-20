import { useState } from "react";
import { Link } from "react-router-dom";
import { placements } from "../../shared/campaign";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type Category, type MemberCampaign } from "../api";
import { Alert, Chips, Muted, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";
import { RedemptionCard } from "./RedemptionCatalog";

export function MemberHome() {
  const [category, setCategory] = useState("");
  const categories = useLoad(() => api<{ categories: Category[] }>("/categories"), []);
  const home = useLoad(
    () => api<{ balance: number; campaigns: MemberCampaign[]; featuredRedemptionItems: RedemptionItem[] }>(`/member/home${category ? `?category=${category}` : ""}`),
    [category],
  );
  const featured = home.data?.campaigns.filter((c) => c.placement === "home-featured") ?? [];

  return (
    <Stack gap={16}>
      <h1>UUPON</h1>
      {home.data && <Link to="/points">點數餘額 {home.data.balance} 點</Link>}
      <Chips
        label="品牌類別"
        value={category}
        onChange={setCategory}
        items={[{ value: "", label: "全部" }, ...(categories.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
      />
      <section aria-labelledby="featured-title">
        <Stack>
          <h2 id="featured-title">{placements["home-featured"]}</h2>
          {home.error && <Alert tone="danger">{home.error}</Alert>}
          {home.data && featured.length === 0 && <Muted>目前沒有精選活動。</Muted>}
          {featured.map((c) => <CampaignCard key={c.id} campaign={c} featured />)}
        </Stack>
      </section>
      <section aria-labelledby="featured-redemptions-title">
        <Stack>
          <h2 id="featured-redemptions-title">精選兌換項目</h2>
          {home.data?.featuredRedemptionItems.length === 0 && <Muted>目前沒有精選兌換項目。</Muted>}
          {home.data?.featuredRedemptionItems.map((item) => <RedemptionCard key={item.id} item={item} />)}
        </Stack>
      </section>
      <Muted>
        更多活動請到 <Link to="/tasks">任務中心</Link>，或從 <Link to="/brands">品牌目錄</Link> 找商家。
      </Muted>
    </Stack>
  );
}
