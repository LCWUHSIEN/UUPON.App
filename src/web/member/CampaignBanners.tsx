import type { MemberCampaign } from "../api";
import { taskTemplateName } from "../labels";
import { Banners, Points } from "../ui";
import { brandImage } from "./brandImage";

/** 首頁最上方的活動圖卡：輪流顯示首頁精選的活動，點圖卡進入任務。 */
export function CampaignBanners({ campaigns }: { campaigns: MemberCampaign[] }) {
  return (
    <Banners label="活動圖卡" items={campaigns.map((c) => ({
      id: c.id,
      to: `/tasks/${encodeURIComponent(c.id)}`,
      image: brandImage(c.brand),
      eyebrow: `${c.brand.name}・${taskTemplateName(c.templateId)}`,
      title: c.name,
      extra: <Points>+{c.reward} 點</Points>,
    }))} />
  );
}
