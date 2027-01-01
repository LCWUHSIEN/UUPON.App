import type { MemberBrand } from "../api";
import cloudbean from "./images/logos/cloudbean.webp";
import dailypick from "./images/logos/dailypick.webp";
import haoshi from "./images/logos/haoshi.webp";
import huantu from "./images/logos/huantu.webp";
import muhe from "./images/logos/muhe.webp";
import sunnytea from "./images/logos/sunnytea.webp";
import wheatfield from "./images/logos/wheatfield.webp";

const brandLogos: Record<string, string> = {
  "brand-cloudbean": cloudbean,
  "brand-sunnytea": sunnytea,
  "brand-haoshi": haoshi,
  "brand-dailypick": dailypick,
  "brand-wheatfield": wheatfield,
  "brand-muhe": muhe,
  "brand-huantu": huantu,
};

/** 已上傳的品牌商標優先，其次使用示範品牌的商標。 */
export const brandLogo = (brand: Pick<MemberBrand, "id" | "logoUrl">): string | undefined =>
  brand.logoUrl ?? brandLogos[brand.id];
