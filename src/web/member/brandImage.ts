import type { MemberBrand } from "../api";
import bakery from "./images/bakery.webp";
import coffee from "./images/coffee.webp";
import dining from "./images/dining.webp";
import drink from "./images/drink.webp";
import lifestyle from "./images/lifestyle.webp";

/** 品牌類別的寫實示意圖。商品主體偏右，方便直版卡片裁切。 */
const categoryImages: Record<string, string> = { coffee, dining, bakery, drinks: drink, retail: lifestyle };

/** 任務圖卡的商品圖：先用品牌上傳的活動圖，沒有就用同類別共用的示意圖；都沒有就不顯示圖片。 */
export const brandImage = (brand: MemberBrand): string | undefined => brand.photoUrl ?? categoryImages[brand.category.id];
