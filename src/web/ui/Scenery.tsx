import type { ReactNode } from "react";

/** 同一座春天的山林，每個分頁走到不同的地方 */
export type SceneName = "meadow" | "camp" | "lake" | "market" | "treehouse";

/**
 * 畫面以 390px 寬的手機為準（x 0–390），左右延伸到寬螢幕。
 * 景深由遠到近：天空與太陽的光暈、遠山、兩層帶霧氣的山丘與樹林、顏色最深的近景，最後是壓在卡片邊角的枝葉。
 * 天空、太陽、山丘的顏色每頁都一樣，只換右側的主角（帳篷、小船、攤位、樹屋）。
 * 文字會直接疊在上面：data-ground 的顏色要和次要文字維持 4.5:1；近景（data-ground="near"）從 y 158 開始，那裡只有標題與內文，
 * 和主要文字維持 4.5:1（e2e/brand-visuals.spec.ts 會檢查）。x 在 -330 到 0 之間是寬螢幕的標題位置，不放大樹和雲。
 */
const LEFT = -765;
const RIGHT = 1155;
const BOTTOM = 236;

type Curve = (x: number) => number;
/** 兩個波疊在一起的山稜線 */
const wave = (base: number, height: number, length: number, shift: number): Curve => (x) =>
  base - height * (0.65 * Math.sin((x + shift) / length) + 0.35 * Math.sin((x + shift * 2) / (length * 0.47)));
/** 有尖峰的遠山 */
const peaks = (base: number, height: number, length: number, shift: number): Curve => (x) => {
  const tri = (v: number) => 1 - Math.abs(((((v / length) % 2) + 2) % 2) - 1);
  return base - height * (0.68 * tri(x + shift) + 0.32 * tri((x + shift) * 1.55 + 40));
};
function area(curve: Curve, step = 10): string {
  let d = `M${LEFT} ${BOTTOM}`;
  for (let x = LEFT; x <= RIGHT; x += step) d += `L${x} ${curve(x).toFixed(1)}`;
  return `${d}L${RIGHT} ${BOTTOM}Z`;
}
const far = peaks(84, 40, 92, 178);
const middle = wave(98, 13, 74, 265);
const close = wave(130, 13, 86, 60);
const near = wave(176, 11, 98, 120);
const shore = wave(216, 7, 118, 20);
const paths = { far: area(far, 4), middle: area(middle), close: area(close), near: area(near), shore: area(shore) };

/** 每次都一樣的亂數，用來排樹林 */
function series(seed: number) {
  let v = seed;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}
/** 沿著稜線的樹林：成群、大小不一。from 左邊到寬螢幕標題的範圍會有文字，不種樹 */
function woods(curve: Curve, seed: number, size: number, gap: number, from: number): { x: number; y: number; size: number }[] {
  const next = series(seed);
  const trees = [];
  for (let x = LEFT; x < RIGHT; x += gap * (0.5 + next())) {
    const grove = Math.sin(x / 47 + seed) + Math.sin(x / 19);
    const keep = next();
    if (grove > 0.35 && keep > 0.25 && (x < -330 || x > from)) trees.push({ x: Math.round(x), y: Math.round(curve(x) + 2), size: +(size * (0.7 + next() * 0.6)).toFixed(2) });
  }
  return trees;
}
const middleWoods = woods(middle, 7, 0.9, 7, 190);
const closeWoods = woods(close, 23, 1.4, 9, 376);

/** 各層是 [受光的稜線, 山腳] */
const p = {
  sky: ["#a9dcec", "#dcf1f0", "#fff1ea"],
  sun: { r: 17, fill: "#fff0b3", glow: "#ffe08a" },
  far: ["#c3dfe6", "#e3f2ec"], middle: ["#b9e0a6", "#dcf1cf"], close: ["#a4d486", "#c3e6a9"], near: ["#8cc665", "#64a648"],
  water: ["#bfe9f3", "#a8dcec"],
  rim: "#f7ffe4", mist: "#ffffff", trunk: "#7c5546",
  /** 兩層樹林：遠的淡、近的深 */
  woods: ["#a9cf9d", "#7db67c"],
  /** 近處的大樹：[亮面, 暗面]，輪流使用 */
  crowns: [["#ffd3de", "#e984a4"], ["#a6dc86", "#4b9a55"], ["#ffc2d2", "#dd7196"]],
} as const;

const bigTrees = [[374, 108, 0.86], [351, 107, 0.62], [-3, 112, 0.5], [-372, 118, 1.25], [-408, 116, 0.9], [500, 116, 1.25], [536, 118, 0.9], [780, 112, 1.1], [-600, 116, 1.1], [960, 116, 1.2]] as const;

function Cloud({ x, y, size, soft }: { x: number; y: number; size: number; soft?: boolean }) {
  return (
    <path transform={`translate(${x} ${y}) scale(${size})`} opacity={soft ? 0.6 : 1} filter={soft ? "url(#scene-soft)" : undefined}
      d="M6 24Q-3 23 0 15 3 9 11 11 14 0 25 3 35-4 43 7 55 5 56 16 57 24 48 24Z" fill="url(#scene-cloud)" />
  );
}

/** 飄在空中的花瓣：[x, y, 角度, 大小] */
const driftAt = [[172, 22, 20, 0.9], [234, 34, -30, 0.7], [128, 60, 50, 0.8], [260, 14, 10, 0.6], [340, 70, 70, 0.8], [6, 84, 15, 1.2], [383, 128, -20, 1.3], [204, 52, 40, 0.6],
  [-60, 30, 0, 0.8], [440, 30, 40, 1], [470, 70, 80, 0.8], [600, 40, 10, 1], [700, 66, -30, 0.9], [-380, 40, 20, 1], [-500, 60, 60, 0.9], [226, 206, 30, 1], [306, 200, -15, 1.1], [352, 208, 60, 0.9]] as const;

const Tent = ({ x, y, size, light, dark }: { x: number; y: number; size: number; light: string; dark: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <ellipse cx="4" cy="1" rx="32" ry="3" fill={p.trunk} opacity=".25" />
    <path d="M-4-34 24-29 38 0H22Z" fill={dark} /><path d="M-4-34-28 0H22Z" fill={light} />
    <path d="M-4-34-13 0H7Z" fill="#5d3b33" /><path d="M-4-34-13 0H-19ZM-4-34 7 0H13Z" fill="#fff6e3" />
    <path d="M-4-34V-46" stroke={p.trunk} strokeWidth="1.4" /><path d="M-4-46 9-42-4-38Z" fill="#ffcf4d" />
  </g>
);

const Stall = ({ x, y, size, color, goods }: { x: number; y: number; size: number; color: string; goods: string[] }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <ellipse cy="1" rx="26" ry="3" fill={p.trunk} opacity=".25" />
    <path d="M-20-30H20V0H-20Z" fill="#6e4738" /><path d="M-22-32V0M22-32V0" stroke="#a87454" strokeWidth="2.6" />
    {goods.map((fill, i) => <circle key={i} cx={-15 + i * 7.5} cy="-14" r="3.8" fill={fill} />)}
    <path d="M-24-12H24V0H-24Z" fill="#c9905f" /><path d="M-24-12H24V-9H-24Z" fill="#e6b988" />
    <path d="M-20-42H20L27-27H-27Z" fill="#fffaf0" />
    <path d="M-20-42H-12L-16.2-27H-27ZM-4-42H4L5.4-27H-5.4ZM12-42H20L27-27H16.2Z" fill={color} />
    {[-21.6, -10.8, 0, 10.8, 21.6].map((cx, i) => <path key={cx} d={`M${cx - 5.4}-27.2a5.4 5 0 0 0 10.8 0Z`} fill={i % 2 ? "#fffaf0" : color} />)}
  </g>
);

/** 餘額卡前面的小丘，讓攤位和樹屋露出來 */
const knoll = <path d="M176 108Q232 71 290 70T404 108Z" fill="url(#scene-close)" stroke={p.rim} strokeOpacity=".75" strokeWidth="1.2" />;

/** 每個場景的主角。站在中景的山丘上，底部會被餘額卡遮住一點，看起來就在卡片後面。 */
const landmarks: Record<SceneName, ReactNode> = {
  meadow: null,
  camp: (
    <>
      <Tent x={262} y={88} size={0.62} light="#7cc6b4" dark="#4a9a8c" />
      <Tent x={304} y={93} size={0.95} light="#ff9d6c" dark="#dd6a43" />
      <path d="M262 62Q236 70 214 88" stroke={p.trunk} strokeOpacity=".5" strokeWidth=".8" fill="none" />
      <g transform="translate(345 97)"><path d="M-7 0 7-3M-7-3 7 0" stroke={p.trunk} strokeWidth="2.4" strokeLinecap="round" /><path d="M0-15Q7-8 4.5-2H-4.5Q-7-7-2-10Z" fill="#ff8a3c" /><path d="M0-9Q3-5 2-2H-2Q-3-5 0-9Z" fill="#ffe07a" /></g>
    </>
  ),
  lake: (
    <>
      <path data-lake="" d="M196 104Q250 90 330 93T470 100Q440 118 340 122T196 104Z" fill="url(#scene-water)" />
      <path d="M232 104H262M286 112H326M330 100H352M268 97H284" stroke="#fff" strokeOpacity=".8" strokeWidth="1.4" strokeLinecap="round" />
      <g transform="translate(298 104)">
        <path d="M-16 3Q0 14 20 3Q12 9-10 8Z" fill="#fff" opacity=".45" />
        <path d="M1-42V-6" stroke={p.trunk} strokeWidth="1.8" /><path d="M3-41Q22-26 21-9H3Z" fill="#fffaf0" /><path d="M-1-37Q-15-24-15-9H-1Z" fill="#ff9d6c" />
        <path d="M-19-6H23Q19 4 11 4H-9Q-16 3-19-6Z" fill="#c4774b" /><path d="M-19-6H23L22-3H-18Z" fill="#e6a878" />
      </g>
      {[[360, 118], [366, 120], [373, 117], [380, 119]].map(([x, y]) => <path key={x} d={`M${x} ${y}V${y! - 18}M${x} ${y! - 14}V${y! - 22}`} stroke="#6aa455" strokeWidth="1.8" strokeLinecap="round" />)}
      {[[360, 100], [373, 99]].map(([x, y]) => <path key={x} d={`M${x} ${y}V${y! - 8}`} stroke="#8d5a3e" strokeWidth="4" strokeLinecap="round" />)}
    </>
  ),
  market: (
    <>
      {knoll}
      <path d="M214 80V20M334 78V16" stroke="#a87454" strokeWidth="2" strokeLinecap="round" /><path d="M214 21Q264 47 334 17" stroke={p.trunk} strokeOpacity=".6" fill="none" />
      {["#ff9d6c", "#ffcf4d", "#7cc6b4", "#f58fae", "#ffcf4d", "#ff9d6c", "#7cc6b4"].map((fill, i) => {
        const t = (i + 0.7) / 7.4;
        const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
        return <path key={i} d={`M${at(214, 264, 334) - 4.5} ${at(21, 47, 17)}h9l-4.5 9Z`} fill={fill} />;
      })}
      <Stall x={247} y={76} size={0.68} color="#4faa8f" goods={["#ffcf4d", "#ff9d6c", "#ffcf4d", "#e9574b", "#ffcf4d"]} />
      <Stall x={299} y={76} size={0.9} color="#ee6f4d" goods={["#8a5a3c", "#fff3df", "#8a5a3c", "#fff3df", "#8a5a3c"]} />
    </>
  ),
  treehouse: (
    <>
    {knoll}
    <g transform="translate(286 77) scale(.76)">
      <ellipse cx="4" cy="1" rx="40" ry="4" fill={p.trunk} opacity=".25" />
      <path d="M-24 1Q-14-6-14-26-15-42-24-52L-19-55Q-9-46 0-46T19-56L24-52Q15-42 15-26 15-6 27 1Z" fill="#a06b4c" /><path d="M7-46Q19-55 19-56L24-52Q15-42 15-26 15-6 27 1H9Q14-20 7-46Z" fill="#7c4f3a" />
      <g fill="url(#scene-crown-1)"><circle cx="-26" cy="-54" r="16" /><circle cx="27" cy="-55" r="16" /><circle cx="-9" cy="-66" r="18" /><circle cx="13" cy="-67" r="17" /></g>
      <path d="M-9 1V-13A8.5 8.5 0 0 1 8 -13V1Z" fill="#5d3b33" /><path d="M-7 1V-13A6.5 6.5 0 0 1 6 -13V1Z" fill="#e2784a" /><circle cx="3" cy="-6" r="1.2" fill="#ffe07a" />
      <circle cx="0" cy="-33" r="6.5" fill="#5d3b33" /><circle cx="0" cy="-33" r="5" fill="#ffe59a" /><path d="M0-38V-28M-5-33H5" stroke="#5d3b33" strokeWidth="1.2" />
      <path d="M33-44V-35" stroke={p.trunk} strokeWidth="1" /><circle cx="33" cy="-30" r="8" fill="#ffe08a" opacity=".5" /><rect x="29.5" y="-35" width="7" height="9" rx="2.5" fill="#ffd65c" stroke={p.trunk} strokeWidth="1" />
      {[[-30, -56], [-12, -72], [18, -74], [32, -52], [4, -60]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="2.2" fill="#ffc4d3" />)}
      <path d="M44 1V-12" stroke={p.trunk} strokeWidth="2" /><path d="M37-12V-18A4 4 0 0 1 41-22H49A4 4 0 0 1 52-18V-12Z" fill="#4faa8f" /><path d="M50-18V-25H54V-22H50" fill="#ee6f4d" />
    </g>
    </>
  ),
};

/** 會員端頁首的風景，同一個主題，每個分頁一個場景（ADR 0029）。plain 只留山林、不畫主角，給標題可能很長的頁面。只是裝飾，報讀器不唸。 */
export function Scenery({ scene, plain }: { scene: SceneName; plain?: boolean }) {
  // 右側有主角時，太陽讓位到左邊
  const landmark = plain ? null : landmarks[scene];
  const sunX = landmark ? 206 : 322;
  const hill = (name: "far" | "middle" | "close" | "near") => (
    <>
      <linearGradient id={`scene-${name}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={{ far: 44, middle: 84, close: 116, near: 164 }[name]} y2={{ far: 104, middle: 132, close: 178, near: 224 }[name]}>
        <stop data-ground={name === "near" ? "near" : "text"} stopColor={p[name][0]} /><stop data-ground={name === "near" ? "near" : "text"} offset="1" stopColor={p[name][1]} />
      </linearGradient>
      <path d={paths[name]} fill={`url(#scene-${name})`} filter={name === "far" ? undefined : "url(#scene-lift)"} />
      {name !== "far" && <path d={paths[name]} fill="none" stroke={p.rim} strokeOpacity=".75" strokeWidth="1.2" />}
    </>
  );
  const trees = (at: typeof middleWoods, color: string) => (
    <path fill={color} d={at.map(({ x, y, size: s }) => `M${x - 4 * s} ${y - 6 * s}a${4 * s} ${5 * s} 0 1 1 ${8 * s} 0a${4 * s} ${5 * s} 0 0 1-${3.3 * s} ${4 * s}V${y}h${-1.4 * s}v${-2 * s}a${4 * s} ${5 * s} 0 0 1-${3.3 * s}-${4 * s}Z`).join("")} />
  );
  return (
    <div className="ui-scene" data-scene={scene} aria-hidden="true">
      <svg viewBox={`${LEFT} 0 ${RIGHT - LEFT} ${BOTTOM}`} preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="scene-sky" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
            <stop data-ground="text" stopColor={p.sky[0]} /><stop data-ground="text" offset=".5" stopColor={p.sky[1]} /><stop data-ground="text" offset="1" stopColor={p.sky[2]} />
          </linearGradient>
          <radialGradient id="scene-glow"><stop stopColor={p.sun.glow} stopOpacity=".95" /><stop offset=".35" stopColor={p.sun.glow} stopOpacity=".4" /><stop offset="1" stopColor={p.sun.glow} stopOpacity="0" /></radialGradient>
          <linearGradient id="scene-cloud" x2="0" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity=".55" /></linearGradient>
          <linearGradient id="scene-mist" x2="0" y2="1"><stop stopColor={p.mist} stopOpacity="0" /><stop offset=".6" stopColor={p.mist} stopOpacity=".6" /><stop offset="1" stopColor={p.mist} stopOpacity="0" /></linearGradient>
          {p.crowns.map(([light, dark], i) => <radialGradient key={i} id={`scene-crown-${i}`} cx=".34" cy=".26" r=".85"><stop stopColor={light} /><stop offset="1" stopColor={dark} /></radialGradient>)}
          <filter id="scene-soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="1.6" /></filter>
          <linearGradient id="scene-water" x2="0" y2="1"><stop data-ground="text" stopColor={p.water[0]} /><stop data-ground="text" offset="1" stopColor={p.water[1]} /></linearGradient>
          {/* 每層山丘在後面那層投下的陰影 */}
          <filter id="scene-lift" x="-2%" y="-30%" width="104%" height="160%"><feDropShadow dx="0" dy="-3" stdDeviation="5" floodColor={p.trunk} floodOpacity=".2" /></filter>
        </defs>
        <rect x={LEFT} width={RIGHT - LEFT} height={BOTTOM} fill="url(#scene-sky)" />
        <circle cx={sunX} cy={42} r={p.sun.r * 4.2} fill="url(#scene-glow)" />
        <circle cx={sunX} cy={42} r={p.sun.r} fill={p.sun.fill} />
        <Cloud x={196} y={22} size={0.62} soft /><Cloud x={346} y={36} size={0.95} /><Cloud x={-470} y={24} size={1.5} /><Cloud x={-560} y={50} size={1} soft />
        <Cloud x={470} y={18} size={1.6} /><Cloud x={640} y={44} size={1} soft /><Cloud x={840} y={26} size={1.4} />
        {hill("far")}
        {trees(middleWoods, p.woods[0])}
        {hill("middle")}
        <rect x={LEFT} y="96" width={RIGHT - LEFT} height="40" fill="url(#scene-mist)" />
        {bigTrees.map(([x, y, size], i) => (
          <g key={x} transform={`translate(${x} ${y - (x > 340 && x < 390 ? 20 : 8)}) scale(${size})`}>
            <ellipse cx="-7" cy="0.5" rx="15" ry="2.6" fill={p.trunk} opacity=".22" />
            <path d="M-2 1Q-.5-8-1-18L-6-24-5-25 0-20 5-26 6-25 1.5-17Q1-8 2.5 1Z" fill={p.trunk} />
            <g fill={`url(#scene-crown-${i % p.crowns.length})`}><circle cx="-8" cy="-23" r="8.5" /><circle cx="8.5" cy="-24" r="8" /><circle cx="0" cy="-32" r="11" /></g>
          </g>
        ))}
        {landmark}
        {trees(closeWoods, p.woods[1])}
        {hill("close")}
        <rect x={LEFT} y="134" width={RIGHT - LEFT} height="44" fill="url(#scene-mist)" />
        {hill("near")}
        {driftAt.map(([x, y, turn, size], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}><path d="M0-4Q4.5-2 2.5 3 0 4.5-2.5 3-4.5-2 0-4Z" fill={i % 2 ? "#f58fae" : "#ffc4d3"} /></g>)}
        <path className="ui-scene-shore" d={paths.shore} />
      </svg>
    </div>
  );
}

const Leaf = ({ x, y, turn, size = 1 }: { x: number; y: number; turn: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
    <path d="M0 0Q12-14 34-1 14 12 0 0Z" fill="url(#sprig-leaf)" />
    <path d="M2 0Q16-3 30-1M9-1 15-6M9-1 15 4.5M17-2 23-6M17-2 23 3" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" fill="none" />
  </g>
);
const Blossom = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    {[0, 72, 144, 216, 288].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0Q-6-5-3-10L0-8.5 3-10Q6-5 0 0Z" fill="url(#sprig-petal)" />)}
    <circle r="2" fill="#c8456f" />{[20, 92, 164, 236, 308].map((a) => <circle key={a} transform={`rotate(${a})`} cy="-4" r=".8" fill="#ffd45e" />)}
  </g>
);
/** 前景的枝葉：壓在餘額卡的下緣兩角，是離眼睛最近的一層。只畫在卡片內容以外的地方。 */
export function Sprigs() {
  const art = (
    <>
      <path d="M96 42Q62 40 44 30T6 26" stroke={p.trunk} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <Leaf x={40} y={30} turn={-150} size={0.6} /><Leaf x={66} y={38} turn={160} size={0.6} />
      <Blossom x={80} y={34} size={1.15} /><Blossom x={60} y={30} size={0.9} /><Blossom x={92} y={18} size={0.8} /><Blossom x={34} y={26} size={0.7} /><Blossom x={12} y={26} size={0.5} />
    </>
  );
  return (
    <span className="ui-sprigs" aria-hidden="true">
      <svg viewBox="0 0 104 56">
        <defs>
          <linearGradient id="sprig-petal" x2="1" y2="1"><stop stopColor="#fff0f4" /><stop offset="1" stopColor="#f7a3bb" /></linearGradient>
          <linearGradient id="sprig-leaf" x2="1" y2="1"><stop stopColor="#bfe58c" /><stop offset="1" stopColor="#5a9e3f" /></linearGradient>
        </defs>
        {art}
      </svg>
      <svg viewBox="0 0 104 56">{art}</svg>
    </span>
  );
}
