import type { ReactNode } from "react";
import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Card, Heading, Muted, Points, Row, Stack, Text, TextLink } from "../ui";
import { StoreLine } from "./StoreLine";
import { TaskBadge } from "./TaskBadge";

/** 會員端活動卡：先說明任務性質與點數，再看內容。點卡片空白處進入任務，品牌與門市可單獨點。 */
export function CampaignCard({ campaign, featured, testId = `campaign-${campaign.id}`, details }: {
  campaign: MemberCampaign;
  featured?: boolean;
  testId?: string;
  /** 取代活動文案的說明 */
  details?: ReactNode;
}) {
  const name = taskTemplateName(campaign.templateId);
  const path = `/tasks/${encodeURIComponent(campaign.id)}`;
  return (
    <Card featured={featured} testId={testId} to={path} label={`${name}：${campaign.name}`}>
      <Stack gap={8}>
        <Stack gap={4}>
          <Row align="between">
            <TaskBadge templateId={campaign.templateId} />
            <Points>+{campaign.reward} 點</Points>
          </Row>
          <Heading level={3}>{campaign.name}</Heading>
        </Stack>
        {details ?? <Text>{campaign.copy}</Text>}
        <Muted>{campaign.endDate} 截止</Muted>
        <Row>
          <TextLink to={`/brands/${encodeURIComponent(campaign.brand.id)}`}>{campaign.brand.name}</TextLink>
          <Muted>{campaign.brand.category.name}</Muted>
        </Row>
        <StoreLine stores={campaign.stores} to={`${path}/stores`} />
      </Stack>
    </Card>
  );
}
