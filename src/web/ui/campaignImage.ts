import { selectCampaignImage } from "../../shared/images";
import auto from "../member/images/auto.webp";
import beauty from "../member/images/beauty.webp";
import bakery from "../../shared/bakery.webp";
import coffee from "../../shared/coffee.webp";
import dining from "../member/images/dining.webp";
import drink from "../../shared/drink.webp";
import lifestyle from "../member/images/lifestyle.webp";
import cloudbeanPurchase from "../member/images/campaigns/cloudbean-purchase.webp";
import dailypickSurvey from "../member/images/campaigns/dailypick-survey.webp";
import muheTicketUse from "../member/images/brand-scenes/muhe.webp";
import haoshiSurvey from "../member/images/campaigns/haoshi-survey.webp";
import haoshiTicketUse from "../member/images/campaigns/haoshi-ticket-use.webp";
import huantuOffPeak from "../member/images/items/huantu-wash.webp";
import sunnyteaOffPeak from "../member/images/campaigns/sunnytea-off-peak.webp";
import sunnyteaPurchase from "../member/images/campaigns/sunnytea-purchase.webp";
import sunnyteaSurvey from "../member/images/campaigns/sunnytea-survey.webp";
import wheatfieldSurvey from "../member/images/campaigns/wheatfield-survey.webp";
import wheatfieldNewYear from "../member/images/campaigns/wheatfield-new-year.webp";

/** 品牌類別的寫實示意圖。商品主體偏右，方便直版卡片裁切。 */
const categoryImages: Record<string, string> = { coffee, dining, bakery, drinks: drink, retail: lifestyle, beauty, auto };

/** 示範活動有專屬情境圖時使用，以活動 ID 避免受排序或篩選影響。 */
const campaignImages: Partial<Record<string, string>> = {
  "campaign-cloudbean-purchase": cloudbeanPurchase,
  "campaign-dailypick-survey": dailypickSurvey,
  "campaign-haoshi-survey": haoshiSurvey,
  "campaign-haoshi-ticket-use": haoshiTicketUse,
  "campaign-huantu-off-peak": huantuOffPeak,
  "campaign-muhe-ticket-use": muheTicketUse,
  "campaign-sunnytea-off-peak": sunnyteaOffPeak,
  "campaign-sunnytea-purchase": sunnyteaPurchase,
  "campaign-sunnytea-survey": sunnyteaSurvey,
  "campaign-wheatfield-demo": wheatfieldSurvey,
  "campaign-wheatfield-new-year": wheatfieldNewYear,
};

export function campaignImage(id: string, photo: string | null, brandPhoto: string | null, categoryId?: string) {
  return selectCampaignImage(photo, brandPhoto, campaignImages[id] ?? (categoryId ? categoryImages[categoryId] : undefined));
}
