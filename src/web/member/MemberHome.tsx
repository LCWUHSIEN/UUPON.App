import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { placements } from "../../shared/campaign";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type Category, type MemberBrand, type MemberCampaign } from "../api";
import { Alert, Button, ButtonLink, CardList, Chips, ChipScroller, Empty, Grid, Heading, LinkCard, Loading, Logo, Muted, Row, Shelf, Stack, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { BrandBanners } from "./BrandBanners";
import { CampaignCard } from "./CampaignCard";
import { PointsBalance } from "./PointsBalance";
import { ReadyRewards } from "./ReadyRewards";
import { PopularItem } from "./RedemptionCard";
import type { MemberOutletContext } from "./taskKind";

export function MemberHome() {
  const { reloadNotices } = useOutletContext<MemberOutletContext>();
  const [category, setCategory] = useState("");
  const categories = useLoad(() => api<{ categories: Category[] }>("/categories"), []);
  const home = useLoad(
    () => api<{ balance: number; campaigns: MemberCampaign[]; popularRedemptionItems: RedemptionItem[] }>(`/member/home${category ? `?category=${category}` : ""}`),
    [category],
  );
  const brands = useLoad(() => api<{ brands: MemberBrand[] }>(`/member/brands${category ? `?category=${category}` : ""}`), [category]);
  const featured = home.data?.campaigns.filter((c) => c.placement === "home-featured") ?? [];

  return (
    <Stack gap={16}>
      <Heading level={1}><Logo /></Heading>
      {!home.error && <PointsBalance balance={home.data?.balance} mascot />}
      <ReadyRewards onEarned={() => { home.reload(); reloadNotices(); }} />
      <ChipScroller>
        <Chips
          label="品牌類別"
          value={category}
          onChange={setCategory}
          items={[{ value: "", label: "全部" }, ...(categories.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
        />
      </ChipScroller>
      {brands.data && brands.data.brands.length > 0 && <BrandBanners key={category} brands={brands.data.brands} />}
      {home.data && (
        <section aria-labelledby="popular-title">
          <Stack>
            <Row align="between">
              <Heading level={2} id="popular-title">熱門兌換商品</Heading>
              <TextLink to="/rewards">查看全部</TextLink>
            </Row>
            {home.data.popularRedemptionItems.length === 0
              ? <Muted>{category ? "這個類別目前沒有可兌換的商品。" : "目前沒有可兌換的商品。"}</Muted>
              : <Shelf>{home.data.popularRedemptionItems.map((item) => <PopularItem key={item.id} item={item} />)}</Shelf>}
          </Stack>
        </section>
      )}
      <section aria-labelledby="featured-title">
        <Stack>
          <Heading level={2} id="featured-title">{placements["home-featured"]}</Heading>
          {home.error && <Alert tone="danger">{home.error}</Alert>}
          {!home.data && !home.error && <Loading />}
          {home.data && featured.length === 0 && (
            category ? (
              <Empty title="這個類別目前沒有精選活動。" action={<Button onClick={() => setCategory("")}>看全部類別</Button>} />
            ) : (
              <Empty title="目前沒有精選活動。" description="點鑽人員核准並發布活動後，就會出現在這裡。"
                action={<ButtonLink to="/admin">點鑽管理端</ButtonLink>} />
            )
          )}
          {featured.length > 0 && <Grid>{featured.map((c) => <CampaignCard key={c.id} campaign={c} />)}</Grid>}
        </Stack>
      </section>
      <CardList><LinkCard to="/brands" title="品牌目錄" note="依類別找商家、門市與營業時間。" /></CardList>
      <Muted>更多任務請到 <TextLink to="/tasks">活動</TextLink> 或 <TextLink to="/surveys">U 問卷</TextLink>。</Muted>
    </Stack>
  );
}
