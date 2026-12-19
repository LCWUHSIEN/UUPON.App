import { Link } from "react-router-dom";
import { getTaskTemplate } from "../../shared/templates";
import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Badge, Card, Muted, Row, Stack } from "../ui";

/** 會員端活動卡：可前往品牌頁與適用門市頁 */
export function CampaignCard({ campaign, featured, inTaskCenter }: {
  campaign: MemberCampaign;
  featured?: boolean;
  inTaskCenter?: boolean;
}) {
  const template = getTaskTemplate(campaign.templateId);
  return (
    <Card featured={featured} testId={`campaign-${campaign.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone="primary">{campaign.brand.category.name}</Badge>
          <Link to={`/brands/${campaign.brand.id}`}>{campaign.brand.name}</Link>
        </Row>
        <h3><Link to={`/brands/${campaign.brand.id}`}>{campaign.name}</Link></h3>
        <p>{campaign.copy}</p>
        <Row>
          <Badge tone="ok">+{campaign.reward} 點</Badge>
          <Muted>{taskTemplateName(campaign.templateId)} · 至 {campaign.endDate}</Muted>
        </Row>
        {(template?.survey || (template?.purchase && campaign.purchaseReady)) && (
          inTaskCenter
            ? <Link to={`/tasks/${campaign.id}`}>查看任務</Link>
            : <Link to="/tasks">前往任務中心</Link>
        )}
        <Row>
          <Muted>適用門市：</Muted>
          {campaign.stores.map((s) => <Link key={s.id} to={`/stores/${s.id}`}>{s.name}</Link>)}
        </Row>
      </Stack>
    </Card>
  );
}
