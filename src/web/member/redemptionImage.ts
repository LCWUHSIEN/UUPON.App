import type { RedemptionItem } from "../../shared/redemption";
import beans from "./images/items/cloudbean-beans.webp";
import latte from "./images/items/cloudbean-latte.webp";
import cup from "./images/items/dailypick-cup.webp";
import bento from "./images/items/haoshi-bento.webp";
import milktea from "./images/items/sunnytea-milktea.webp";
import cutlery from "./images/items/dailypick-cutlery.webp";
import notebook from "./images/items/dailypick-notebook.webp";
import tote from "./images/items/dailypick-tote.webp";
import rice from "./images/items/haoshi-rice.webp";
import soup from "./images/items/haoshi-soup.webp";
import oolong from "./images/items/sunnytea-oolong.webp";
import wintermelon from "./images/items/sunnytea-wintermelon.webp";
import cloudbean from "./images/logos/cloudbean.svg";
import dailypick from "./images/logos/dailypick.svg";
import haoshi from "./images/logos/haoshi.svg";
import sunnytea from "./images/logos/sunnytea.svg";
import wheatfield from "./images/logos/wheatfield.svg";

/*
 * 示範品牌的示意商標與商品圖，都是自製的，不是真實商品。
 * 點鑽人員上傳圖片後，優先使用上傳的圖片（ADR 0013）。
 */
const itemImages: Record<string, string> = {
  "redemption-cloudbean-latte": latte,
  "redemption-cloudbean-beans": beans,
  "redemption-sunnytea-milktea": milktea,
  "redemption-haoshi-bento": bento,
  "redemption-dailypick-cup": cup,
  "redemption-dailypick-cutlery": cutlery,
  "redemption-dailypick-notebook": notebook,
  "redemption-dailypick-tote": tote,
  "redemption-haoshi-rice": rice,
  "redemption-haoshi-soup": soup,
  "redemption-sunnytea-oolong": oolong,
  "redemption-sunnytea-wintermelon": wintermelon,
};
const brandLogos: Record<string, string> = {
  "brand-cloudbean": cloudbean,
  "brand-sunnytea": sunnytea,
  "brand-haoshi": haoshi,
  "brand-dailypick": dailypick,
  "brand-wheatfield": wheatfield,
};

export const itemImage = (item: RedemptionItem): string | undefined => item.photoUrl ?? itemImages[item.id];
export const brandLogo = (brand: RedemptionItem["brand"]): string | undefined => brand.logoUrl ?? brandLogos[brand.id];

/** 卡片上品牌另外列出，所以名稱去掉開頭的品牌名；優惠券的名稱本來就以「券」結尾，商品則沒有。 */
export const itemName = ({ title, brand }: RedemptionItem): string =>
  title.startsWith(brand.name) && title.length > brand.name.length ? title.slice(brand.name.length).trim() : title;
