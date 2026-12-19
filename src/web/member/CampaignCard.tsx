import type { MemberCampaign } from "../api";
import { Badge, Card, Muted, Row, Stack } from "../ui";
import { taskTemplateName } from "../labels";

export function CampaignCard({ campaign, featured }: { campaign: MemberCampaign; featured?: boolean }) {
  return (
    <Card to={`/brands/${campaign.brand.id}`} featured={featured} testId={`campaign-${campaign.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone="primary">{campaign.brand.category.name}</Badge>
          <Muted>{campaign.brand.name}</Muted>
        </Row>
        <h3>{campaign.name}</h3>
        <p>{campaign.copy}</p>
        <Row>
          <Badge tone="ok">+{campaign.reward} 點</Badge>
          <Muted>{taskTemplateName(campaign.templateId)} · 至 {campaign.endDate}</Muted>
        </Row>
      </Stack>
    </Card>
  );
}
