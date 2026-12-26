import type { ReactNode } from "react";

export type Season = "spring" | "summer" | "autumn" | "winter";

/**
 * 畫面以 390px 寬的手機為準（x 0–390），左右延伸到寬螢幕。
 * 標題與說明會直接疊在天空和山丘上，所以 ground 的顏色必須和次要文字維持 4.5:1（e2e/brand-visuals.spec.ts 會檢查）；
 * 樹、太陽這些小東西放在右側與卡片下緣；x 在 -330 到 0 之間是寬螢幕的標題位置，不放樹和雲。
 */
const LEFT = -765;
const RIGHT = 1155;
const BOTTOM = 220;

/** 兩個波疊在一起的山稜線 */
function ridge(base: number, height: number, length: number, shift: number): string {
  let d = `M${LEFT} ${BOTTOM}`;
  for (let x = LEFT; x <= RIGHT; x += 15) {
    const y = base - height * (0.65 * Math.sin((x + shift) / length) + 0.35 * Math.sin((x + shift * 2) / (length * 0.47)));
    d += `L${x} ${y.toFixed(1)}`;
  }
  return `${d}L${RIGHT} ${BOTTOM}Z`;
}
const ridges = [ridge(80, 17, 74, 265), ridge(112, 15, 92, 40), ridge(146, 13, 80, 250), ridge(182, 9, 96, 90)];
/** 頁面底色蓋住山腳，邊緣是平緩的弧線 */
const shore = ridge(206, 7, 118, 20);

const Tree = ({ x, y, size = 1, crown, shade, trunk }: { x: number; y: number; size?: number; crown: string; shade: string; trunk: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-1.6 0 -1-14H1L1.6 0Z" fill={trunk} />
    <circle cy="-20" r="11" fill={crown} />
    <path d="M3-30.6A11 11 0 0 1-6-10.8 13 13 0 0 0 3-30.6Z" fill={shade} />
  </g>
);

const Fir = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-1.5 0V-6H1.500V0Z" fill="#8a7468" />
    <path d="M0-36 7-22H4L10-13H6L13-4H-13L-6-13H-10L-4-22H-7Z" fill="#6fa3a0" />
    <path d="M0-36 7-22Q3-24 0-21-3-24-7-22ZM-10-13Q-6-17-4-22L-1-18-5-13ZM-13-4Q-8-8-6-13L-2-9-7-4Z" fill="#fff" />
  </g>
);

const Cloud = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${size})`} d="M6 24Q-2 23 0 16 2 10 10 11 13 1 24 3 34-3 42 7 54 5 55 15 57 24 48 24Z" fill="#fff" />
);

/** 重複的小圖案（花瓣、落葉、雪） */
const scatter = (points: [x: number, y: number, turn: number][], shape: (key: number) => ReactNode) =>
  points.map(([x, y, turn], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${turn})`}>{shape(i)}</g>);

const scenes: Record<Season, { sky: [string, string]; hills: [string, string, string, string]; back: ReactNode; front: ReactNode }> = {
  spring: {
    sky: ["#d3eef3", "#fdf3ee"],
    hills: ["#d6edc6", "#c3e4ae", "#b1da98", "#a3d189"],
    back: <><circle cx="318" cy="50" r="19" fill="#ffd97a" /><Cloud x={-470} y={26} /><Cloud x={470} y={34} size={1.2} /></>,
    front: (
      <>
        {[[372, 71, 0.75], [353, 72, 0.55], [-372, 100, 1], [520, 99, 1.1], [840, 69, 1]].map(([x, y, size]) => (
          <Tree key={x} x={x} y={y} size={size} crown="#f7b6c8" shade="#ee9db4" trunk="#9a6a55" />
        ))}
        {scatter([[182, 20, 20], [309, 18, -30], [6, 78, 50], [381, 118, 10], [324, 78, 70], [-40, 40, 0], [440, 22, 40], [600, 60, 10]],
          () => <path d="M0-3.6Q4-2 2.5 2.5 0 4-2.5 2.5-4-2 0-3.6Z" fill="#f39db5" />)}
        {scatter([[214, 199, 0], [238, 195, 0], [297, 192, 0], [330, 195, 0], [372, 197, 0], [-30, 196, 0], [430, 192, 0], [560, 194, 0]],
          (i) => <><circle r="3" fill={i % 2 ? "#fff" : "#f7a8bf"} /><circle r="1.2" fill="#f2b22e" /></>)}
      </>
    ),
  },
  summer: {
    sky: ["#a9dcf5", "#e4f6f3"],
    hills: ["#bfe8cf", "#a5dfb8", "#8ed5a3", "#8dd1a1"],
    back: (
      <>
        <g stroke="#ffc93c" strokeWidth="3" strokeLinecap="round">
          {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0-26V-31" transform={`translate(288 44) rotate(${i * 30})`} />)}
        </g>
        <circle cx="288" cy="44" r="19" fill="#ffc93c" />
        <Cloud x={172} y={30} size={0.9} /><Cloud x={-470} y={30} size={1.3} /><Cloud x={480} y={22} size={1.5} /><Cloud x={760} y={40} />
      </>
    ),
    front: (
      <>
        {[[372, 71, 0.75], [353, 72, 0.55], [-372, 100, 1.1], [500, 98, 1.2], [532, 98, 0.8], [860, 73, 1]].map(([x, y, size]) => (
          <Tree key={x} x={x} y={y} size={size} crown="#58b87b" shade="#43a268" trunk="#8a6246" />
        ))}
        {scatter([[208, 200, 0], [286, 193, 0], [352, 197, 0], [-24, 198, 0], [440, 194, 0], [610, 196, 0]],
          () => <path d="M-5 0Q-5-5-8-8M0 0V-11M5 0Q5-5 8-8" stroke="#4fae74" strokeWidth="2" strokeLinecap="round" fill="none" />)}
      </>
    ),
  },
  autumn: {
    sky: ["#fde3c0", "#fff5e4"],
    hills: ["#f8dcae", "#f5cf96", "#f2c283", "#edb877"],
    back: <><circle cx="304" cy="50" r="24" fill="#f79a4b" /><Cloud x={-470} y={30} /><Cloud x={500} y={26} size={1.3} /></>,
    front: (
      <>
        {[[372, 71, 0.75, 0], [353, 72, 0.55, 1], [-372, 100, 1.1, 1], [508, 98, 1.2, 0], [540, 98, 0.8, 1], [850, 71, 1, 0]].map(([x, y, size, kind]) => (
          <Tree key={x} x={x} y={y} size={size} crown={kind ? "#efad2f" : "#e2703a"} shade={kind ? "#dc9620" : "#cb5a29"} trunk="#7d4f3a" />
        ))}
        {scatter([[176, 26, 20], [262, 34, -40], [8, 80, 60], [380, 116, 15], [-36, 60, 0], [430, 40, 40], [226, 199, 80], [304, 193, -20], [362, 197, 35], [620, 80, 10]],
          (i) => <path d="M-5 0Q0-5 6 0 0 5-5 0ZM-8 0H-4" fill={i % 2 ? "#e2703a" : "#d9922a"} stroke={i % 2 ? "#e2703a" : "#d9922a"} strokeWidth=".8" />)}
      </>
    ),
  },
  winter: {
    sky: ["#bcd4ea", "#dbe7f4"],
    hills: ["#f5f9fc", "#e2ecf6", "#cfdfed", "#bdd2e5"],
    back: <><circle cx="314" cy="46" r="17" fill="#fff3cf" /><circle cx="314" cy="46" r="25" fill="#fff3cf" opacity=".45" /><Cloud x={-470} y={34} size={1.2} /><Cloud x={490} y={28} size={1.3} /></>,
    front: (
      <>
        {[[372, 71, 0.68], [354, 72, 0.5], [-372, 100, 1.1], [505, 98, 1.2], [540, 98, 0.8], [850, 71, 1]].map(([x, y, size]) => <Fir key={x} x={x} y={y} size={size} />)}
        {scatter([[150, 22, 0], [186, 50, 0], [236, 18, 0], [274, 44, 0], [326, 16, 0], [8, 62, 0], [382, 84, 0], [120, 58, 0], [210, 196, 0], [292, 190, 0], [356, 194, 0], [-40, 50, 0], [430, 30, 0], [600, 60, 0], [700, 30, 0]],
          (i) => <circle r={i % 3 ? 2 : 3} fill="#fff" />)}
      </>
    ),
  },
};

/** 會員端頁首的風景，依分頁換季節（ADR 0029）。只是裝飾，報讀器不唸。 */
export function SeasonScene({ season }: { season: Season }) {
  const { sky, hills, back, front } = scenes[season];
  return (
    <div className="ui-scene" data-season={season} aria-hidden="true">
      <svg viewBox={`${LEFT} 0 ${RIGHT - LEFT} ${BOTTOM}`} preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="ui-scene-sky" x2="0" y2="1">
            <stop data-ground="" stopColor={sky[0]} /><stop data-ground="" offset=".6" stopColor={sky[1]} />
          </linearGradient>
        </defs>
        <path d={`M${LEFT} 0H${RIGHT}V${BOTTOM}H${LEFT}Z`} fill="url(#ui-scene-sky)" />
        {back}
        <path data-ground="" d={ridges[0]} fill={hills[0]} />
        <path data-ground="" d={ridges[1]} fill={hills[1]} />
        <path data-ground="" d={ridges[2]} fill={hills[2]} />
        <path data-ground="" d={ridges[3]} fill={hills[3]} />
        {front}
        <path className="ui-scene-shore" d={shore} />
      </svg>
    </div>
  );
}
