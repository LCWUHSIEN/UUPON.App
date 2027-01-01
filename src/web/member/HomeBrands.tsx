import type { MemberBrand } from "../api";
import { BrandTiles, Heading, Row, Stack, TextLink } from "../ui";
import { brandLogo } from "./brandLogo";
import cloudbean from "./images/brand-scenes/cloudbean.webp";
import dailypick from "./images/brand-scenes/dailypick.webp";
import haoshi from "./images/brand-scenes/haoshi.webp";
import huantu from "./images/brand-scenes/huantu.webp";
import muhe from "./images/brand-scenes/muhe.webp";
import sunnytea from "./images/brand-scenes/sunnytea.webp";
import wheatfield from "./images/brand-scenes/wheatfield.webp";

const brandScenes: Record<string, string> = {
  "brand-cloudbean": cloudbean,
  "brand-dailypick": dailypick,
  "brand-haoshi": haoshi,
  "brand-huantu": huantu,
  "brand-muhe": muhe,
  "brand-sunnytea": sunnytea,
  "brand-wheatfield": wheatfield,
};

/** 首頁最多放幾個品牌；其餘在品牌目錄 */
const HOME_BRAND_LIMIT = 6;

/** 首頁最下方的品牌圖卡：兩兩並排，點圖卡進入品牌頁 */
export function HomeBrands({ brands }: { brands: MemberBrand[] }) {
  return (
    <section aria-labelledby="brands-title">
      <Stack>
        <Row align="between">
          <Heading level={2} id="brands-title">合作品牌</Heading>
          <TextLink to="/brands">看全部品牌</TextLink>
        </Row>
        <BrandTiles label="品牌圖卡" items={brands.slice(0, HOME_BRAND_LIMIT).map((b) => ({
          id: b.id,
          to: `/brands/${encodeURIComponent(b.id)}`,
          image: brandScenes[b.id] ?? b.photoUrl ?? undefined,
          logo: brandLogo(b),
          eyebrow: b.category.name,
          title: b.name,
        }))} />
      </Stack>
    </section>
  );
}
