import type { ReactNode } from "react";
import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Badge, campaignImage, Clamp, ClauseText, Heading, Muted, PhotoCard, Points, Row, Stack } from "../ui";
import { TaskBadge } from "./TaskBadge";

/** 會員端活動卡：只留任務類型、點數、名稱、說明與期限，整張點了進入任務；品牌、門市與資格在任務頁。 */
export function CampaignCard({ campaign, compact, testId = `campaign-${campaign.id}`, details, query = "" }: {
  campaign: MemberCampaign;
  /** 活動與 U 問卷的清單：手機上說明只留兩行 */
  compact?: boolean;
  testId?: string;
  /** 取代活動文案的說明 */
  details?: ReactNode;
  /** 清單的篩選條件，帶到任務頁，返回時才能還原 */
  query?: string;
}) {
  const name = taskTemplateName(campaign.templateId);
  return (
    <PhotoCard image={campaignImage(campaign.id, campaign.photoUrl, campaign.brand.photoUrl, campaign.brand.category.id)} compact={compact} testId={testId} to={`/tasks/${encodeURIComponent(campaign.id)}${query}`} label={`${name}：${campaign.name}`}
      badge={<TaskBadge templateId={campaign.templateId} />} corner={<Points>+{campaign.reward} 點</Points>}>
      <Stack gap={8}>
        <Heading level={3}>{campaign.name}</Heading>
        {details ?? <Clamp><ClauseText>{campaign.copy}</ClauseText></Clamp>}
        {campaign.upcoming
          ? <Row><Badge tone="info">即將開始</Badge><Muted>{campaign.startDate} 開始</Muted></Row>
          : <Muted>{campaign.endDate} 截止</Muted>}
      </Stack>
    </PhotoCard>
  );
}
