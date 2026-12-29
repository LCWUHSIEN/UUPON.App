import { useSearchParams } from "react-router-dom";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type MemberBrand } from "../api";
import {
  Alert, ButtonLink, CheckChip, Chips, ChipScroller, Empty, Fact, Facts, Heading, HiddenLabelField, Loading, Muted, Row, Select, Stack, TextLink, TileGrid,
} from "../ui";
import { useLoad } from "../useLoad";
import { NearbyOffers } from "./NearbyOffers";
import { PointsBalance } from "./PointsBalance";
import { readyRewardText, useReadyRewards } from "./ReadyRewards";
import { RedemptionCard } from "./RedemptionCard";

type View = "all" | "nearby";

type LocationLinks = Pick<RedemptionItem, "brand" | "stores">;

export function RedemptionLocations({ brand, stores }: LocationLinks) {
  return (
    <Facts>
      <Fact label="品牌"><TextLink to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</TextLink></Fact>
      <Fact label="適用門市">
        <Row>{stores.map((store) => <TextLink key={store.id} to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</TextLink>)}</Row>
      </Fact>
    </Facts>
  );
}

const sorts = [{ value: "low", label: "點數低到高" }, { value: "high", label: "點數高到低" }];

export function RedemptionCatalog() {
  // 顯示方式與篩選放在網址，從商品頁或票券返回時留在原本的清單
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "nearby" ? "nearby" : "all";
  const affordable = params.get("affordable") === "1";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") === "high" ? "high" : "low";
  const setFilter = (key: string, value: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value);
    else next.delete(key);
    return next;
  }, { replace: true });
  const catalog = useLoad(() => api<{ items: RedemptionItem[] }>("/member/redemption-items"), []);
  const points = useLoad(() => api<{ balance: number }>("/member/points"), []);
  // 類別由品牌決定；讀取失敗時只是少了類別篩選
  const brands = useLoad(() => api<{ brands: MemberBrand[] }>("/member/brands"), []);
  const ready = useReadyRewards();
  const categoryOf = new Map(brands.data?.brands.map((b) => [b.id, b.category]));
  const items = catalog.data?.items ?? [];
  const categories = [...new Map(items.flatMap((i) => categoryOf.get(i.brand.id) ?? []).map((c) => [c.id, c.name]))];
  const balance = points.data?.balance;
  const shown = items
    .filter((i) => (!category || categoryOf.get(i.brand.id)?.id === category) && (!affordable || (balance !== undefined && i.pointCost <= balance)))
    .sort((a, b) => (sort === "low" ? 1 : -1) * (a.pointCost - b.pointCost));
  const afterReady = items.filter((i) => i.pointCost <= (balance ?? 0) + ready.total).length;
  // 兌換後或被拒時，所需點數與點數餘額一起重新讀取；以商城清單判斷是否已取得新的所需點數
  const quote = {
    data: catalog.data,
    error: catalog.error ?? points.error,
    reload: () => {
      catalog.reload();
      points.reload();
    },
  };
  return (
    <Stack gap={16}>
      <Heading level={1}>商城</Heading>
      {!points.error && <PointsBalance balance={balance} />}
      {points.error && <Alert tone="danger">{points.error}</Alert>}
      <Chips label="顯示方式" value={view} onChange={(next) => setFilter("view", next === "nearby" ? next : "")}
        items={[{ value: "all", label: "全部商品" }, { value: "nearby", label: "附近可兌換" }]} />
      {view === "nearby" ? <NearbyOffers onRedeemed={points.reload} /> : (
        <>
          {catalog.error && <Alert tone="danger">{catalog.error}</Alert>}
          {!catalog.data && !catalog.error && <Loading />}
          {catalog.data && items.length === 0 && <Muted>目前沒有可兌換的項目。</Muted>}
          {items.length > 0 && (
            <>
              <ChipScroller>
                <CheckChip label="我換得起" checked={affordable} onChange={(on) => setFilter("affordable", on ? "1" : "")} />
                {categories.length > 0 && (
                  <Chips label="商品類別" value={category} onChange={(next) => setFilter("category", next)}
                    items={[{ value: "", label: "全部" }, ...categories.map(([value, label]) => ({ value, label }))]} />
                )}
              </ChipScroller>
              <Row align="between">
                <Muted>共 {shown.length} 件商品</Muted>
                <HiddenLabelField label="排序">
                  <Select options={sorts} value={sort} onChange={(e) => setFilter("sort", e.target.value === "high" ? "high" : "")} />
                </HiddenLabelField>
              </Row>
              {shown.length > 0 ? (
                <TileGrid>
                  {shown.map((item) => <RedemptionCard key={item.id} item={item} balance={balance} quote={quote} />)}
                </TileGrid>
              ) : balance !== undefined && (
                <Empty title={category ? "這個類別沒有換得起的商品。" : "目前的點數還換不到商品。"}
                  description={ready.total > 0 ? `今天就能拿 ${ready.total} 點，拿到後可以換 ${afterReady} 件商品。` : undefined}
                  action={ready.total > 0
                    ? <ButtonLink variant="primary" to={ready.rewards.length === 1 ? readyRewardText[ready.rewards[0].kind].to : "/me"}>去拿 {ready.total} 點</ButtonLink>
                    : <ButtonLink variant="primary" to="/surveys">去賺點數</ButtonLink>} />
              )}
            </>
          )}
        </>
      )}
    </Stack>
  );
}
