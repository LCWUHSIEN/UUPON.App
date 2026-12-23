import type { RedemptionItem } from "../../shared/redemption";
import beans from "./images/items/cloudbean-beans.webp";
import latte from "./images/items/cloudbean-latte.webp";
import cup from "./images/items/dailypick-cup.webp";
import bento from "./images/items/haoshi-bento.webp";
import milktea from "./images/items/sunnytea-milktea.webp";
import cloudbean from "./images/logos/cloudbean.svg";
import dailypick from "./images/logos/dailypick.svg";
import haoshi from "./images/logos/haoshi.svg";
import sunnytea from "./images/logos/sunnytea.svg";
import wheatfield from "./images/logos/wheatfield.svg";

/*
 * 示範品牌的示意商標與商品圖，都是自製的，不是真實商品。
 * 做好上傳功能後，這裡改成優先回傳品牌與商品自己的圖片（ADR 0012）。
 */
const itemImages: Record<string, string> = {
  "redemption-cloudbean-latte": latte,
  "redemption-cloudbean-beans": beans,
  "redemption-sunnytea-milktea": milktea,
  "redemption-haoshi-bento": bento,
  "redemption-dailypick-cup": cup,
};
const brandLogos: Record<string, string> = {
  "brand-cloudbean": cloudbean,
  "brand-sunnytea": sunnytea,
  "brand-haoshi": haoshi,
  "brand-dailypick": dailypick,
  "brand-wheatfield": wheatfield,
};

export const itemImage = (itemId: string): string | undefined => itemImages[itemId];
export const brandLogo = (brandId: string): string | undefined => brandLogos[brandId];

/** 卡片上品牌另外列出，所以名稱去掉開頭的品牌名；優惠券的名稱本來就以「券」結尾，商品則沒有。 */
export const itemName = ({ title, brand }: RedemptionItem): string =>
  title.startsWith(brand.name) && title.length > brand.name.length ? title.slice(brand.name.length).trim() : title;
