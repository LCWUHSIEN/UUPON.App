import { useParams } from "react-router-dom";
import { api, type MemberBrand, type MemberCampaign, type MemberStore } from "../api";
import { Alert, Badge, Card, CardList, Grid, Heading, Loading, Muted, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignCard } from "./CampaignCard";

export function BrandPage() {
  const { id } = useParams();
  const page = useLoad(
    () => api<{ brand: MemberBrand; stores: MemberStore[]; campaigns: MemberCampaign[] }>(`/member/brands/${id}`),
    [id],
  );
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Loading />;
  const { brand, stores, campaigns } = page.data;
  return (
    <Stack gap={16}>
      <Stack gap={6}>
        <Heading level={1}>{brand.name}</Heading>
        <Muted>{brand.category.name}</Muted>
        <Text>{brand.description}</Text>
      </Stack>
      <section aria-labelledby="brand-campaigns">
        <Stack>
          <Heading level={2} id="brand-campaigns">進行中的活動</Heading>
          {campaigns.length === 0 && <Muted>目前沒有進行中的活動。</Muted>}
          {campaigns.length > 0 && <Grid>{campaigns.map((c) => <CampaignCard key={c.id} campaign={c} />)}</Grid>}
        </Stack>
      </section>
      <section aria-labelledby="brand-stores">
        <Stack>
          <Heading level={2} id="brand-stores">門市</Heading>
          <CardList>{stores.map((s) => (
            <Card key={s.id} to={`/stores/${s.id}`} label={s.name}>
              <Row>
                <strong>{s.name}</strong>
                <Badge tone={s.openNow ? "ok" : "neutral"}>{s.openNow ? "營業中" : "已打烊"}</Badge>
              </Row>
              <Muted>{s.address}</Muted>
            </Card>
          ))}</CardList>
        </Stack>
      </section>
    </Stack>
  );
}
