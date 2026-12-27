import camp from "./scenery/camp.webp";
import lake from "./scenery/lake.webp";
import market from "./scenery/market.webp";
import meadow from "./scenery/meadow.webp";
import treehouse from "./scenery/treehouse.webp";
import type { CSSProperties } from "react";

/** 同一座春天的山谷，每個分頁走到不同的地方 */
const scenes = { meadow, camp, lake, market, treehouse };
export type SceneName = keyof typeof scenes;

/** full 是首頁的草原：雲從樹後面飄過、櫻花落下；petals 只有櫻花，用在其他分頁 */
export type SceneMotion = "full" | "petals";

/** 每片花瓣：起點（畫面寬度的 %）、大小（px）、落下的秒數、已經落了幾秒。前後錯開，畫面上隨時有幾片 */
const petals = [
  [104, 14, 13, 0], [88, 11, 16, 9], [70, 13, 14, 4], [112, 12, 17, 13], [96, 15, 12, 7], [52, 11, 18, 15], [80, 14, 15, 11],
  [120, 11, 14, 5], [62, 12, 13, 1], [100, 13, 19, 16], [38, 11, 16, 7], [76, 12, 17, 2], [110, 14, 15, 10], [26, 12, 14, 12],
  [66, 13, 18, 10], [92, 12, 15, 3], [46, 14, 17, 5], [106, 11, 16, 14],
] as const;

/**
 * 會員端頁首的手繪風景（ADR 0029）。每張圖的主角都在右半邊，左邊留給標題；位置與大小在 ui.css 的 .ui-scene。
 * 寬螢幕比圖寬時，左邊接一張左右相反的同一張圖。只是裝飾，報讀器不唸。
 * 系統設定減少動態效果時，不顯示雲和櫻花。
 */
export function Scenery({ scene, motion }: { scene: SceneName; motion?: SceneMotion }) {
  return (
    <div className="ui-scene" data-scene={scene} data-motion={motion} aria-hidden="true">
      <img src={scenes[scene]} alt="" /><img src={scenes[scene]} alt="" />
      {motion === "full" && <span className="ui-sky"><i /><i /><i /></span>}
      {motion && (
        <span className="ui-petals">
          {petals.map(([x, size, seconds, fallen], i) => (
            <i key={i} style={{ "--x": `${x}%`, "--size": `${size}px`, "--fall": `${seconds}s`, "--fallen": `-${fallen}s`, "--shape": i % 4 } as CSSProperties} />
          ))}
        </span>
      )}
    </div>
  );
}
