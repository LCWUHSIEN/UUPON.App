import type { MemberBrand } from "../api";
import bakery from "./images/bakery.webp";
import coffee from "./images/coffee.webp";
import dining from "./images/dining.webp";
import drink from "./images/drink.webp";
import lifestyle from "./images/lifestyle.webp";

/** 品牌類別的示意圖（3D 算圖，不是真實商品）。商品主體放在畫面右側，直版卡片只會用到右半邊。 */
const categoryImages: Record<string, string> = { coffee, dining, bakery, drinks: drink, retail: lifestyle };

/**
 * 任務圖卡的商品圖。目前同類別的品牌共用一張；沒有對應圖片的類別不顯示圖片。
 * 之後品牌可以上傳自己的圖片時，只要在這裡優先回傳品牌的圖片（ADR 0012）。
 */
export const brandImage = (brand: MemberBrand): string | undefined => categoryImages[brand.category.id];
