import type { ReactNode } from "react";
import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Badge, ClauseText, Heading, Muted, PhotoCard, Points, Row, Stack, TextLink } from "../ui";
import { brandImage } from "./brandImage";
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
    <PhotoCard image={brandImage(campaign.brand)} featured={featured} testId={testId} to={path} label={`${name}：${campaign.name}`}
      badge={<TaskBadge templateId={campaign.templateId} />} corner={<Points>+{campaign.reward} 點</Points>}>
      <Stack gap={8}>
        <Heading level={3}>{campaign.name}</Heading>
        {details ?? <ClauseText>{campaign.copy}</ClauseText>}
        {campaign.upcoming
          ? <Row><Badge tone="info">即將開始</Badge><Muted>{campaign.startDate} 開始</Muted></Row>
          : <Muted>{campaign.endDate} 截止</Muted>}
        <Row>
          <TextLink to={`/brands/${encodeURIComponent(campaign.brand.id)}`}>{campaign.brand.name}</TextLink>
          <Muted>{campaign.brand.category.name}</Muted>
        </Row>
        <StoreLine stores={campaign.stores} to={`${path}/stores`} />
      </Stack>
    </PhotoCard>
  );
}
