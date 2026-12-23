import type { MemberBrand } from "../api";
import { Banners, ClauseText } from "../ui";
import { brandImage } from "./brandImage";

/** 首頁最上方的品牌圖卡：輪流介紹品牌，點圖卡進入品牌頁。任務與問卷只列在下方的首頁精選。 */
export function BrandBanners({ brands }: { brands: MemberBrand[] }) {
  return (
    <Banners label="品牌圖卡" items={brands.map((b) => ({
      id: b.id,
      to: `/brands/${encodeURIComponent(b.id)}`,
      image: brandImage(b),
      eyebrow: b.category.name,
      title: b.name,
      description: <ClauseText>{b.description}</ClauseText>,
    }))} />
  );
}
