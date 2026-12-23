import { useSearchParams } from "react-router-dom";
import type { RedemptionItem } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Chips, Heading, Loading, Muted, Row, Stack, TextLink, TileGrid } from "../ui";
import { useLoad } from "../useLoad";
import { NearbyOffers } from "./NearbyOffers";
import { PointsBalance } from "./PointsBalance";
import { RedemptionCard } from "./RedemptionCard";

type View = "all" | "nearby";

type LocationLinks = Pick<RedemptionItem, "brand" | "stores">;

export function RedemptionLocations({ brand, stores }: LocationLinks) {
  return (
    <Stack gap={6}>
      <TextLink to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</TextLink>
      <Row>
        <span>適用門市</span>
        {stores.map((store) => <TextLink key={store.id} to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</TextLink>)}
      </Row>
    </Stack>
  );
}

export function RedemptionCatalog() {
  // 顯示方式放在網址，從商品頁或票券返回時留在原本的清單
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "nearby" ? "nearby" : "all";
  const catalog = useLoad(() => api<{ items: RedemptionItem[] }>("/member/redemption-items"), []);
  const points = useLoad(() => api<{ balance: number }>("/member/points"), []);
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
      <Heading level={1}>兌點商城</Heading>
      {!points.error && <PointsBalance balance={points.data?.balance} />}
      {points.error && <Alert tone="danger">{points.error}</Alert>}
      <Chips label="顯示方式" value={view} onChange={(next) => setParams(next === "nearby" ? { view: next } : {})}
        items={[{ value: "all", label: "全部商品" }, { value: "nearby", label: "附近可兌換" }]} />
      {view === "nearby" ? <NearbyOffers onRedeemed={points.reload} /> : (
        <>
          {catalog.error && <Alert tone="danger">{catalog.error}</Alert>}
          {!catalog.data && !catalog.error && <Loading />}
          {catalog.data?.items.length === 0 && <Muted>目前沒有可兌換的項目。</Muted>}
          {catalog.data && catalog.data.items.length > 0 && (
            <TileGrid>
              {catalog.data.items.map((item) => (
                <RedemptionCard key={item.id} item={item} balance={points.data?.balance} quote={quote} />
              ))}
            </TileGrid>
          )}
        </>
      )}
    </Stack>
  );
}
