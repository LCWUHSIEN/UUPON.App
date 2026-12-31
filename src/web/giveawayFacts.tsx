import { giveawayText, type Giveaway } from "../shared/giveaway";
import { Fact } from "./ui";

/** 任務頁與會員端預覽的贈品說明，沒有贈品時不顯示。放在 Facts 裡 */
export const giveawayFacts = (giveaway: Giveaway | null) => giveaway && [
  <Fact key="giveaway" label="贈品">{giveawayText(giveaway) || "未填寫"}</Fact>,
  <Fact key="giveaway-pickup" label="領取方式">{giveaway.pickup || "未填寫"}</Fact>,
];
