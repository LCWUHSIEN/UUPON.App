import { Link } from "react-router-dom";
import { redemptionKindLabels, type RedemptionItem } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Badge, Card, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

type LocationLinks = Pick<RedemptionItem, "brand" | "stores">;

export function RedemptionLocations({ brand, stores }: LocationLinks) {
  return (
    <Stack gap={6}>
      <Link to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</Link>
      <Row>
        <span>適用門市</span>
        {stores.map((store) => <Link key={store.id} to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</Link>)}
      </Row>
    </Stack>
  );
}

export function RedemptionCard({ item }: { item: RedemptionItem }) {
  return (
    <Card>
      <Stack gap={8}>
        <Link to={`/rewards/${encodeURIComponent(item.id)}`}>{item.title}</Link>
        <Row><Badge>{redemptionKindLabels[item.kind]}</Badge><strong>{item.pointCost} 點</strong></Row>
        <RedemptionLocations brand={item.brand} stores={item.stores} />
      </Stack>
    </Card>
  );
}

export function RedemptionCatalog() {
  const catalog = useLoad(() => api<{ items: RedemptionItem[] }>("/member/redemption-items"), []);
  return (
    <Stack gap={16}>
      <h1>兌點商城</h1>
      {catalog.error && <Alert tone="danger">{catalog.error}</Alert>}
      {!catalog.data && !catalog.error && <Muted>載入中…</Muted>}
      {catalog.data?.items.length === 0 && <Muted>目前沒有可兌換的項目。</Muted>}
      {catalog.data?.items.map((item) => <RedemptionCard key={item.id} item={item} />)}
    </Stack>
  );
}
