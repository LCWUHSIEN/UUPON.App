import camp from "./scenery/camp.webp";
import lake from "./scenery/lake.webp";
import market from "./scenery/market.webp";
import meadow from "./scenery/meadow.webp";
import treehouse from "./scenery/treehouse.webp";

/** 同一座春天的山谷，每個分頁走到不同的地方 */
const scenes = { meadow, camp, lake, market, treehouse };
export type SceneName = keyof typeof scenes;

/**
 * 會員端頁首的手繪風景（ADR 0029）。每張圖的主角都在右半邊，左邊留給標題；位置與大小在 ui.css 的 .ui-scene。
 * 寬螢幕比圖寬時，左邊接一張左右相反的同一張圖。只是裝飾，報讀器不唸。
 */
export function Scenery({ scene }: { scene: SceneName }) {
  return (
    <div className="ui-scene" data-scene={scene} aria-hidden="true">
      <img src={scenes[scene]} alt="" /><img src={scenes[scene]} alt="" />
    </div>
  );
}
