import { useParams } from "react-router-dom";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type MemberCampaign, type MemberStore } from "../api";
import { Alert, BackLink, Badge, Card, CardList, Heading, Loading, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { taskKindOf, useTaskTab } from "./taskKind";

interface Subject {
  brandId: string;
  storeIds: string[];
}

/** 品牌頁的 API 才有地址與營業狀態，所以從品牌的門市中挑出適用的。 */
async function applicableStores({ brandId, storeIds }: Subject) {
  const { stores } = await api<{ stores: MemberStore[] }>(`/member/brands/${encodeURIComponent(brandId)}`);
  return stores.filter((s) => storeIds.includes(s.id));
}

function StoreList({ title, back, stores }: { title: string; back: string; stores: MemberStore[] }) {
  return (
    <Stack gap={16}>
      <BackLink to={back}>返回{title}</BackLink>
      <Heading level={1}>適用門市（{stores.length} 間）</Heading>
      <CardList>{stores.map((s) => (
        <Card key={s.id} to={`/stores/${encodeURIComponent(s.id)}`} label={s.name}>
          <Stack gap={4}>
            <Row align="between">
              <strong>{s.name}</strong>
              <Badge tone={s.openNow ? "ok" : "neutral"}>{s.openNow ? "營業中" : "已打烊"}</Badge>
            </Row>
            <Muted>{s.address}</Muted>
          </Stack>
        </Card>
      ))}</CardList>
    </Stack>
  );
}

/** 任務的適用門市 */
export function TaskStoresPage() {
  const { id = "" } = useParams();
  const page = useLoad(async () => {
    const { campaigns } = await api<{ campaigns: MemberCampaign[] }>("/member/home");
    const campaign = campaigns.find((c) => c.id === id);
    if (!campaign) throw new Error("找不到可參與的任務");
    const subject = { brandId: campaign.brand.id, storeIds: campaign.stores.map((s) => s.id) };
    return { kind: taskKindOf(campaign.templateId), title: campaign.name, stores: await applicableStores(subject) };
  }, [id]);
  useTaskTab(page.data && page.data.kind);
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Loading />;
  return <StoreList title={page.data.title} back={`/tasks/${encodeURIComponent(id)}`} stores={page.data.stores} />;
}

/** 兌換項目的適用門市 */
export function RedemptionStoresPage() {
  const { id = "" } = useParams();
  const page = useLoad(async () => {
    const { item } = await api<{ item: RedemptionItem }>(`/member/redemption-items/${encodeURIComponent(id)}`);
    const subject = { brandId: item.brand.id, storeIds: item.stores.map((s) => s.id) };
    return { title: item.title, stores: await applicableStores(subject) };
  }, [id]);
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Loading />;
  return <StoreList title={page.data.title} back={`/rewards/${encodeURIComponent(id)}`} stores={page.data.stores} />;
}
