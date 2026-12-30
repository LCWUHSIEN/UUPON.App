import type { MemberBrand } from "../api";
import { Banners, ClauseText } from "../ui";
import { brandLogo } from "./brandLogo";
import cloudbean from "./images/brand-scenes/cloudbean.webp";
import dailypick from "./images/brand-scenes/dailypick.webp";
import haoshi from "./images/brand-scenes/haoshi.webp";
import sunnytea from "./images/brand-scenes/sunnytea.webp";
import wheatfield from "./images/brand-scenes/wheatfield.webp";

const brandScenes: Record<string, string> = {
  "brand-cloudbean": cloudbean,
  "brand-dailypick": dailypick,
  "brand-haoshi": haoshi,
  "brand-sunnytea": sunnytea,
  "brand-wheatfield": wheatfield,
};

/** 首頁最上方的品牌圖卡：輪流介紹品牌，點圖卡進入品牌頁。任務與問卷只列在下方的首頁精選。 */
export function BrandBanners({ brands }: { brands: MemberBrand[] }) {
  return (
    <Banners label="品牌圖卡" items={brands.map((b) => ({
      id: b.id,
      to: `/brands/${encodeURIComponent(b.id)}`,
      logo: brandLogo(b),
      scene: brandScenes[b.id],
      category: b.category.id,
      eyebrow: b.category.name,
      title: b.name,
      description: <ClauseText>{b.description.replace(/，僅供展示。?$/, "。")}</ClauseText>,
    }))} />
  );
}
