import { getTaskTemplate } from "../../shared/templates";
import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Badge, Card, Heading, Muted, Row, Stack, Text, TextLink } from "../ui";
import { taskKindOf, taskKinds, withVerb } from "./taskKind";

/** 會員端活動卡：可前往品牌頁與適用門市頁 */
export function CampaignCard({ campaign, featured, inTaskList }: {
  campaign: MemberCampaign;
  featured?: boolean;
  inTaskList?: boolean;
}) {
  const template = getTaskTemplate(campaign.templateId);
  const kind = taskKindOf(campaign.templateId);
  return (
    <Card featured={featured} testId={`campaign-${campaign.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone="primary">{campaign.brand.category.name}</Badge>
          <TextLink to={`/brands/${campaign.brand.id}`}>{campaign.brand.name}</TextLink>
        </Row>
        <Heading level={3}>{campaign.name}</Heading>
        <Text>{campaign.copy}</Text>
        <Row>
          <Badge tone="ok">+{campaign.reward} 點</Badge>
          <Muted>{taskTemplateName(campaign.templateId)} · 至 {campaign.endDate}</Muted>
        </Row>
        {(template?.survey || template?.purchase) && (
          inTaskList
            ? <TextLink to={`/tasks/${campaign.id}`}>查看任務</TextLink>
            : <TextLink to={taskKinds[kind].path}>{withVerb("前往", kind)}</TextLink>
        )}
        <Row>
          <Muted>適用門市：</Muted>
          {campaign.stores.map((s) => <TextLink key={s.id} to={`/stores/${s.id}`}>{s.name}</TextLink>)}
        </Row>
      </Stack>
    </Card>
  );
}
