import type { MemberCampaign } from "../api";
import bakery from "./images/bakery.webp";
import coffee from "./images/coffee.webp";
import dining from "./images/dining.webp";
import drink from "./images/drink.webp";
import lifestyle from "./images/lifestyle.webp";
import cloudbeanPurchase from "./images/campaigns/cloudbean-purchase.webp";
import dailypickSurvey from "./images/campaigns/dailypick-survey.webp";
import dailypickWinBack from "./images/campaigns/dailypick-win-back.webp";
import haoshiSurvey from "./images/campaigns/haoshi-survey.webp";
import haoshiTicketUse from "./images/campaigns/haoshi-ticket-use.webp";
import sunnyteaOffPeak from "./images/campaigns/sunnytea-off-peak.webp";
import sunnyteaPurchase from "./images/campaigns/sunnytea-purchase.webp";
import sunnyteaSurvey from "./images/campaigns/sunnytea-survey.webp";
import wheatfieldSurvey from "./images/campaigns/wheatfield-survey.webp";
import wheatfieldNewYear from "./images/campaigns/wheatfield-new-year.webp";

/** 品牌類別的寫實示意圖。商品主體偏右，方便直版卡片裁切。 */
const categoryImages: Record<string, string> = { coffee, dining, bakery, drinks: drink, retail: lifestyle };

/** 示範活動有專屬情境圖時使用，以活動 ID 避免受排序或篩選影響。 */
const campaignImages: Partial<Record<string, string>> = {
  "campaign-cloudbean-purchase": cloudbeanPurchase,
  "campaign-dailypick-survey": dailypickSurvey,
  "campaign-dailypick-win-back": dailypickWinBack,
  "campaign-haoshi-survey": haoshiSurvey,
  "campaign-haoshi-ticket-use": haoshiTicketUse,
  "campaign-sunnytea-off-peak": sunnyteaOffPeak,
  "campaign-sunnytea-purchase": sunnyteaPurchase,
  "campaign-sunnytea-survey": sunnyteaSurvey,
  "campaign-wheatfield-demo": wheatfieldSurvey,
  "campaign-wheatfield-new-year": wheatfieldNewYear,
};

/** 品牌已上傳的活動圖優先，其次是活動專用圖與品牌類別的預設圖。 */
export const campaignImage = ({ id, brand }: Pick<MemberCampaign, "id" | "brand">): string | undefined =>
  brand.photoUrl ?? campaignImages[id] ?? categoryImages[brand.category.id];
