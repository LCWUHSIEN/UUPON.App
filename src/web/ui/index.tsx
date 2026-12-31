import {
  Children,
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type ChangeEvent,
  type CSSProperties,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Badge as AstryxBadge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { Card as AstryxCard } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Field as AstryxField } from "@astryxdesign/core/Field";
import { FormLayoutContext } from "@astryxdesign/core/FormLayout";
import { Grid as AstryxGrid } from "@astryxdesign/core/Grid";
import { Heading as AstryxHeading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link as AstryxLink, LinkProvider } from "@astryxdesign/core/Link";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import {
  Table as AstryxTable,
  TableBody,
  TableCell as AstryxTableCell,
  TableHeader,
  TableHeaderCell,
  TableRow as AstryxTableRow,
} from "@astryxdesign/core/Table";
import { Text as AstryxText } from "@astryxdesign/core/Text";
import { TextArea as AstryxTextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Theme } from "@astryxdesign/core/theme";
import { ToggleButton, ToggleButtonGroup } from "@astryxdesign/core/ToggleButton";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import { VStack } from "@astryxdesign/core/VStack";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "./theme/uupon.css";
import "./ui.css";
import { uuponTheme } from "./theme/uupon";
import logoUrl from "./brand/uupon-logo.png";
import mascotBodyUrl from "./brand/mascot-body.webp";
import mascotHandUrl from "./brand/mascot-hand.webp";
import pointsIconUrl from "./brand/points-icon.png";
import { Scenery, type SceneMotion, type SceneName } from "./Scenery";

/* 介面元件。頁面只使用這裡的元件；只有這個資料夾可以引用 @astryxdesign/*（ADR 0009）。 */

/** 包在整個 App 外面，提供 UUPON 主題。只做淺色，不跟隨系統的深色模式。 */
export function AppTheme({ children }: { children: ReactNode }) {
  return (
    <Theme theme={uuponTheme} mode="light">
      <LinkProvider component={RouterLink}>{children}</LinkProvider>
    </Theme>
  );
}

/** Astryx 的連結都經過這裡：站內路徑用 React Router 換頁，外部網址用一般連結。 */
function RouterLink({ href = "", ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { ref?: Ref<HTMLAnchorElement> }) {
  return href.startsWith("/") ? <Link to={href} {...props} /> : <a href={href} {...props} />;
}

/** 取出 children 的文字，給需要字串 label 的 Astryx 元件用（例如「確認{動作}」會拆成兩段文字）。 */
const textOf = (children: ReactNode): string => Children.toArray(children).filter((c) => typeof c !== "object").join("");

/** 分頁標題的後半；點鑽管理端寫明是管理端，和會員端同時開啟時分得出來 */
const SiteNameContext = createContext("UUPON");

/** 分頁標題跟著頁面的大標題，例如「活動｜UUPON」。沒有文字的大標題（首頁的商標）只顯示網站名稱；null 不處理。 */
function usePageTitle(title: string | null) {
  const site = useContext(SiteNameContext);
  useEffect(() => {
    if (title === null) return;
    document.title = title ? `${title}｜${site}` : site;
    return () => { document.title = site; };
  }, [title, site]);
}

/* 排版 */

/** 頁面用的間距（px）對應到 Astryx 的間距級距；一級是 4px。 */
const gapSteps = { 4: 1, 6: 1.5, 8: 2, 12: 3, 16: 4 } as const;
export type Gap = keyof typeof gapSteps;

export function Stack({ children, gap = 12 }: { children: ReactNode; gap?: Gap }) {
  return <VStack gap={gapSteps[gap]}>{children}</VStack>;
}

/** 橫排。align="end" 時內容靠右，主要按鈕放在最右邊，方便右手拇指點按。 */
export function Row({ children, gap = 8, align = "start" }: { children: ReactNode; gap?: Gap; align?: "start" | "end" | "between" }) {
  return <HStack gap={gapSteps[gap]} wrap="wrap" vAlign="center" hAlign={align}>{children}</HStack>;
}

/** 卡片格線。欄數由可用寬度自動決定，最多 max 欄。 */
export function Grid({ children, minWidth = 280, max = 3 }: { children: ReactNode; minWidth?: number; max?: number }) {
  return <AstryxGrid columns={{ minWidth, max }} gap={3} className="ui-grid">{children}</AstryxGrid>;
}

/** 商品卡的格子：依寬度自動決定一排幾張，手機兩張、電腦四張；文字放大時自動減少 */
export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="ui-grid ui-tile-grid">{children}</div>;
}

export function Heading({ level, id, children }: { level: 1 | 2 | 3; id?: string; children: ReactNode }) {
  usePageTitle(level === 1 ? textOf(children) : null);
  return <AstryxHeading level={level} id={id} className="ui-block-text">{children}</AstryxHeading>;
}

/** 一段內文 */
export function Text({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <AstryxText as="p" display="block" weight={strong ? "semibold" : undefined} className="ui-block-text">{children}</AstryxText>;
}

/** 一段短文案，每個逗點後換行，讓每行是一個完整的句子片段。太長的片段仍會自動換行。 */
export function ClauseText({ children }: { children: string }) {
  const clauses = children.match(/[^，]*，|[^，]+$/g) ?? [];
  return <Text>{clauses.map((clause, i) => <span key={i} className="ui-clause">{clause}</span>)}</Text>;
}

/** UUPON 商標。放在標題裡時，報讀器唸「UUPON」。 */
export function Logo() {
  return <img src={logoUrl} alt="UUPON" width={380} height={111} className="ui-logo" />;
}

/** 點數數字，全站同一種寫法，前面是點數圖示。 */
export function Points({ children, size = "md" }: { children: ReactNode; size?: "md" | "lg" }) {
  return <AstryxText size={size === "lg" ? "3xl" : "xl"} weight="bold" hasTabularNumbers className={size === "lg" ? "ui-points ui-points--lg" : "ui-points"}><img src={pointsIconUrl} alt="" className="ui-points-icon" />{children}</AstryxText>;
}

/** 一行放得下就顯示 children；放不下（會換行）時改顯示 fallback。寬度改變時重新判斷。 */
export function FitLine({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const measure = () => setFits(line.current!.scrollWidth <= box.current!.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    observer.observe(line.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="ui-fit-line">
      {/* 放不下時仍留著量寬度，但看不到、點不到，報讀器也不唸 */}
      <div ref={line} className="ui-fit-line-content" inert={!fits}>{children}</div>
      {!fits && fallback}
    </div>
  );
}

/** 可以收合的框。收合時仍看得到 summary。 */
export function Disclosure({ summary, isOpen, onOpenChange, testId, children }: {
  summary: ReactNode;
  testId?: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}) {
  return (
    <AstryxCard padding={4} data-testid={testId}>
      <Collapsible trigger={summary} isOpen={isOpen} onOpenChange={onOpenChange}>
        <div className="ui-disclosure-content">{children}</div>
      </Collapsible>
    </AstryxCard>
  );
}

/** 「標籤＋內容」清單，children 是 Fact。標籤較長時用 wide。 */
export function Facts({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <MetadataList label={{ position: "start", width: wide ? "7em" : "5em" }}>{children}</MetadataList>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <MetadataListItem label={label}>{children}</MetadataListItem>;
}

/** 紀錄清單：每筆左邊是內容，右邊是數字，窄螢幕也不會擠成一字一行。children 是 RecordRow */
export function RecordList({ children }: { children: ReactNode }) {
  return <ul className="ui-records">{children}</ul>;
}

export function RecordRow({ children, end }: { children: ReactNode; end: ReactNode }) {
  return (
    <li>
      <VStack gap={1}>{children}</VStack>
      {end}
    </li>
  );
}

/** 載入中：先畫出卡片形狀，內容出現時版面不跳動；報讀器會唸「載入中」。 */
export function Loading() {
  return (
    <div aria-busy="true">
      <VisuallyHidden>載入中…</VisuallyHidden>
      <Grid>{[0, 1, 2].map((i) => <Skeleton key={i} height={200} index={i} />)}</Grid>
    </div>
  );
}

/** 空清單：說明沒有內容，並給下一步。inline 用在頁面中的一個區塊：只佔一列，不顯示吉祥物 */
export function Empty({ title, description, action, inline }: { title: string; description?: string; action?: ReactNode; inline?: boolean }) {
  if (inline) return <AstryxCard padding={4}><div className="ui-empty ui-empty--inline"><Muted>{title}</Muted>{action}</div></AstryxCard>;
  return <div className="ui-empty"><EmptyState title={title} description={description} actions={action} isCompact /></div>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <AstryxText type="supporting" color="secondary">{children}</AstryxText>;
}

/** 卡片。有 to 時整張可點，label 是卡片標題，也是報讀器唸出的連結名稱；卡片裡的其他連結仍可單獨點。 */
export function Card({ children, subdued, testId, onOpen, ...link }: {
  children: ReactNode;
  /** 弱化，用在已經結束、只供查閱的內容 */
  subdued?: boolean;
  testId?: string;
  /** 打開連結時一併執行，例如把通知標示為已讀。點卡片空白處時可能執行兩次，重複執行不能有副作用 */
  onOpen?: () => void;
} & ({ to: string; label: string } | { to?: undefined; label?: undefined })) {
  const props = { "data-testid": testId, padding: 4, variant: subdued ? "muted" : "default", children } as const;
  return link.to === undefined ? <AstryxCard {...props} /> : <ClickableCard href={link.to} label={link.label} onClickCapture={onOpen} {...props} />;
}

/** 把性質相同的多張 Card 併成一張清單，中間用細線分隔 */
export function CardList({ children }: { children: ReactNode }) {
  return <div className="ui-card-list">{children}</div>;
}

/** 連到另一頁的入口：標題、一句說明，右邊是箭頭 */
export function LinkCard({ to, title, note }: { to: string; title: string; note?: string }) {
  return (
    <Card to={to} label={title}>
      <div className="ui-link-row">
        <VStack gap={1}><Heading level={2}>{title}</Heading>{note && <Muted>{note}</Muted>}</VStack>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </div>
    </Card>
  );
}

/**
 * 從餘額卡後面探頭、揮手的吉祥物（ADR 0029）。身體與手掌是從原圖切開的兩張圖，座標和原圖相同；手臂是一段圓弧，長度、粗細和原圖相同，沒有折角。
 * 先畫輪廓、再疊橘色填滿，手臂和身體在任何角度都不會有接縫。只能移動和旋轉，不可以縮放或傾斜。
 */
function Mascot() {
  return (
    <span className="ui-mascot" aria-hidden="true">
      <svg className="ui-mascot-figure" viewBox="0 0 411 530">
        <g className="ui-mascot-arm"><path d="M110 311A51.9 51.9 0 0 1 49.6 292.1" className="ui-mascot-line" /></g>
        <image href={mascotBodyUrl} width="411" height="530" />
        <g className="ui-mascot-arm">
          <path d="M76.5 311.8A51.9 51.9 0 0 1 49.6 292.1l-1.7-2.5" className="ui-mascot-line ui-mascot-cuff" />
          <image href={mascotHandUrl} width="411" height="530" transform="translate(49.6 292.1) rotate(110.5) translate(-62.4 -357.9)" />
          <path d="M110 311A51.9 51.9 0 0 1 49.6 292.1l-3.4-4.9" className="ui-mascot-fill" />
        </g>
      </svg>
    </span>
  );
}

/**
 * 點數餘額卡：左邊是餘額，右邊是點數紀錄入口（在點數紀錄頁時省略）。還沒載入時先顯示「…」，版面不跳動。
 * 0 點時點數紀錄還是空的，右邊改成「去賺點數」（earnTo），點數紀錄改為文字連結。
 */
export function BalanceCard({ balance, recordsTo, earnTo, mascot }: { balance: number | undefined; recordsTo?: string; earnTo?: string; mascot?: boolean }) {
  // 按鈕會隨餘額改變時，等餘額載入後才顯示，會員不會按到剛換掉的按鈕
  const waiting = earnTo !== undefined && balance === undefined;
  const main = !recordsTo || waiting ? null : earnTo && balance === 0 ? { to: earnTo, text: "去賺點數" } : { to: recordsTo, text: "點數紀錄" };
  return (
    <div className="ui-balance">
      {mascot && <Mascot />}
      <div className="ui-balance-card" data-testid="points-balance">
        <div className="ui-balance-main">
          <p>
            點數餘額{" "}
            <span className="ui-balance-value ui-points"><img src={pointsIconUrl} alt="" className="ui-points-icon" />{balance ?? "…"}<span className="ui-balance-unit"> 點</span></span>
          </p>
          {recordsTo && main && main.to !== recordsTo && <Link to={recordsTo} className="ui-balance-minor">點數紀錄</Link>}
        </div>
        {main && (
          <Link to={main.to} className="ui-balance-records">{main.text}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></Link>
        )}
      </div>
    </div>
  );
}

/**
 * 有商品圖的可點卡片。直版（639px 以下）圖片在右側往左淡出，文字留在左邊的白底上；寬版圖片在上、文字在下。
 * 圖片只是裝飾，報讀器不唸；沒有圖片時就是一般卡片。
 */
export function PhotoCard({ image, badge, corner, children, compact, testId, to, label }: {
  image?: string;
  /** 卡片左上角 */
  badge: ReactNode;
  /** 手機版在左側類型標籤旁，寬版在同一列右側 */
  corner: ReactNode;
  children: ReactNode;
  /** 直版縮小，一次看得到更多張：Clamp 只留兩行 */
  compact?: boolean;
  testId?: string;
  to: string;
  label: string;
}) {
  return (
    <ClickableCard href={to} label={label} data-testid={testId} padding={4}
      className={["ui-photo-card", image && "ui-photo-card--image", compact && "ui-photo-card--compact"].filter(Boolean).join(" ")}>
      {image && <img src={image} alt="" loading="lazy" width={960} height={600} className="ui-photo" />}
      <div className="ui-photo-head">{badge}<div className="ui-photo-corner">{corner}</div></div>
      <div className="ui-photo-body">{children}</div>
    </ClickableCard>
  );
}

/** 圖卡縮小時最多兩行的文字，超過截斷；完整內容要在卡片連過去的頁面看得到 */
export function Clamp({ children }: { children: ReactNode }) {
  return <div className="ui-clamp">{children}</div>;
}

/** 直接疊在頁首風景上的說明，加淺色底才讀得清楚；action 放在右邊 */
export function SceneNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="ui-scene-bar"><div className="ui-scene-note">{children}</div>{action}</div>;
}

/** 品牌商標與名稱。沒有商標時用名稱的第一個字。商標只是裝飾，報讀器只唸名稱。 */
export function BrandMark({ logo, name }: { logo?: string; name: string }) {
  return (
    <span className="ui-brand-mark">
      {logo ? <img src={logo} alt="" width={24} height={24} /> : <span aria-hidden="true" className="ui-brand-initial">{name.slice(0, 1)}</span>}
      <span>{name}</span>
    </span>
  );
}

/**
 * 商品卡：圖片在上，依序是品牌、名稱、點數與按鈕，整張可點。
 * 名稱最多兩行，超過就截斷；一行時不留空白，同一排的卡片一樣高。label 是完整名稱，給報讀器用。
 */
export function ItemCard({ to, label, headingLevel, image, tag, brand, title, points, action }: {
  to: string;
  label: string;
  headingLevel: 2 | 3;
  image?: string;
  tag: string;
  brand: ReactNode;
  title: string;
  points: ReactNode;
  action: ReactNode;
}) {
  return (
    <ClickableCard href={to} label={label} padding={0} className="ui-item-card">
      <div className="ui-item-media">
        {image && <img src={image} alt="" loading="lazy" width={560} height={560} />}
        <span className="ui-item-tag">{tag}</span>
      </div>
      <div className="ui-item-body">
        {brand}
        <div className="ui-item-title"><Heading level={headingLevel}>{title}</Heading></div>
        {points}
        <div className="ui-item-action">{action}</div>
      </div>
    </ClickableCard>
  );
}

/** 精簡的商品架，children 是 ShelfItem。手機一排兩個，寬版一排四個；手機文字放大時改成一排一個 */
export function Shelf({ children }: { children: ReactNode }) {
  return <ul className="ui-shelf">{children}</ul>;
}

/** 商品架上的商品：品牌、名稱與點數，整塊可點。名稱最多兩行；label 是完整名稱，給報讀器用。 */
export function ShelfItem({ to, label, image, brand, title, points }: {
  to: string;
  label: string;
  image?: string;
  brand: string;
  title: string;
  points: ReactNode;
}) {
  return (
    <li className="ui-shelf-item">
      <div className="ui-shelf-media">
        {image && <img src={image} alt="" loading="lazy" width={560} height={560} />}
      </div>
      <Muted>{brand}</Muted>
      <Link to={to} aria-label={label} className="ui-shelf-title">{title}</Link>
      {points}
    </li>
  );
}

const BANNER_INTERVAL_MS = 4_000;
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 輪播圖卡：每 4 秒換下一張，最後一張之後回到第一張；也可以左右滑動或點圓點。
 * 游標停留在圖卡上、圖卡取得焦點或系統設定減少動態效果時不自動切換。
 * 目前是第幾張由捲動位置決定，所以滑動、圓點與自動切換的結果一致。
 */
export function Banners({ label, items }: {
  label: string;
  items: { id: string; to: string; logo?: string; scene?: string; category: string; eyebrow: string; title: string; description: ReactNode }[];
}) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const count = items.length;
  const active = !reducedMotion && !hovered && !focused && count > 1;

  const show = (index: number) => {
    const list = track.current!;
    const slide = list.children[index] as HTMLElement;
    list.scrollTo({
      left: slide.offsetLeft - (list.clientWidth - slide.offsetWidth) / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };
  const syncCurrent = () => {
    const list = track.current!;
    const middle = list.scrollLeft + list.clientWidth / 2;
    const distances = [...list.children].map((el) => Math.abs((el as HTMLElement).offsetLeft + (el as HTMLElement).offsetWidth / 2 - middle));
    setCurrent(distances.indexOf(Math.min(...distances)));
  };
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // 換到新的一張就重新計時，手動滑動後不會馬上又被換掉
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => show((current + 1) % count), BANNER_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [active, current, count]);

  return (
    <section aria-label={label} className="ui-banners">
      <ul ref={track} className="ui-banner-track" onScroll={syncCurrent}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") setHovered(false); }}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        {items.map((item) => (
          <li key={item.id} className="ui-banner" data-category={item.category}>
            <div className={item.scene ? "ui-banner-identity ui-banner-identity--scene" : "ui-banner-identity"} aria-hidden="true">
              {item.scene
                ? <img className="ui-banner-scene" src={item.scene} alt="" />
                : item.logo ? <img className="ui-banner-logo" src={item.logo} alt="" /> : <span>{Array.from(item.title.trim()).slice(0, 2).join("")}</span>}
            </div>
            <div className="ui-banner-body">
              <div className="ui-banner-kicker">
                {item.scene && item.logo && <img className="ui-banner-logo" src={item.logo} alt="" width={40} height={40} />}
                <span className="ui-banner-eyebrow">{item.eyebrow}</span>
              </div>
              <Link to={item.to} className="ui-banner-title">{item.title}</Link>
              <div className="ui-banner-description">{item.description}</div>
            </div>
          </li>
        ))}
      </ul>
      {count > 1 && (
        <div className="ui-banner-controls">
          {items.map((item, i) => (
            <button key={item.id} type="button" className="ui-banner-dot" aria-label={`第 ${i + 1} 張：${item.title}`}
              aria-current={i === current ? "true" : undefined} onClick={() => show(i)} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 商品卡與它的對話框；對話框要放在可點的卡片外面 */
export function Tile({ testId, children }: { testId: string; children: ReactNode }) {
  return <div className="ui-tile" data-testid={testId}>{children}</div>;
}

/** 需要會員先回應的對話框。Esc 或點外面等於取消；busy 時不能關閉。關閉後游標回到打開它的按鈕。 */
export function Modal({ title, isOpen, busy, onClose, children }: {
  title: string;
  isOpen: boolean;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }} purpose={busy ? "required" : "info"} width={360} padding={4} className="ui-modal">
      <Stack>
        <DialogHeader title={title} />
        {children}
      </Stack>
    </Dialog>
  );
}

/** 選擇圖片檔的按鈕。選完就清空，所以重選同一個檔案也會觸發。 */
export function ImageFileButton({ label, onPick }: { label: string; onPick: (file: File) => void }) {
  return (
    <label className="ui-file-button">
      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onPick(file);
      }} />
      {label}
    </label>
  );
}

/** 選擇多個檔案，也可以把檔案拖進來 */
export function FileDrop({ label, hint, accept, disabled, onPick }: {
  label: string; hint: string; accept: string; disabled?: boolean; onPick: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label className="ui-file-drop" data-over={over || undefined}
      onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
      <input type="file" multiple accept={accept} disabled={disabled} onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length > 0) onPick(files);
      }} />
      <span className="ui-file-drop-label">{label}</span>
      <Muted>{hint}</Muted>
    </label>
  );
}

/** 圖片在會員端的樣子：商標（圓形）、商城商品卡、任務圖卡的直版與寬版。裁切與淡出和實際卡片相同。 */
export function ImagePreview({ src, shape, caption }: { src: string; shape: "logo" | "tile" | "card-narrow" | "card-wide"; caption: string }) {
  return (
    <figure className="ui-image-preview">
      <img src={src} alt={`${caption}預覽`} className={`ui-crop ui-crop--${shape}`} />
      <figcaption><Muted>{caption}</Muted></figcaption>
    </figure>
  );
}

/* 按鈕與連結 */

export type ButtonVariant = "default" | "primary" | "danger";
const buttonVariants = { default: "secondary", primary: "primary", danger: "destructive" } as const;

export function Button({ variant = "default", size = "md", type = "button", disabled = false, onClick, name, expanded, children }: {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** 給報讀器的完整名稱，用在同一頁有很多同名按鈕時，例如「編輯 雲豆咖啡」。要以看得到的文字開頭。 */
  name?: string;
  /** 按鈕控制展開與收合時，目前是否展開 */
  expanded?: boolean;
  children: ReactNode;
}) {
  const groupDisabled = useContext(DisabledContext);
  return (
    <AstryxButton label={name ?? textOf(children)} variant={buttonVariants[variant]} size={size} type={type} aria-expanded={expanded}
      isDisabled={disabled || groupDisabled} onClick={onClick} className={size === "lg" ? "ui-button--lg" : undefined}>
      {name && children}
    </AstryxButton>
  );
}

/** 外觀是按鈕的站內連結 */
export function ButtonLink({ to, children, variant = "default" }: { to: string; children: ReactNode; variant?: ButtonVariant }) {
  return <AstryxButton label={textOf(children)} variant={buttonVariants[variant]} href={to} />;
}

/** 開新分頁的外部連結，外觀同按鈕（例如地圖導航） */
export function ExternalButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return <AstryxButton label={textOf(children)} variant="secondary" href={href} target="_blank" rel="noopener noreferrer" />;
}

/** 文字連結 */
export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <AstryxLink href={to} type="inherit" hasUnderline className="ui-link">{children}</AstryxLink>;
}

/** 子頁最上方的返回連結。全站同一種寫法：箭頭加「返回＋去處」 */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="ui-back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg><span>{children}</span></Link>;
}

/* 表單 */

/** 外層 Fieldset 停用時，讓裡面的 Astryx 元件一起停用；原生 fieldset 的 disabled 不會改變它們的外觀與狀態。 */
const DisabledContext = createContext(false);

/** Field 把標籤交給裡面的輸入元件，由輸入元件連同標籤一起畫。 */
const FieldContext = createContext<{ label: string; inline?: boolean; hidden?: boolean; required?: boolean }>({ label: "" });

/** 欄位標籤。children 是單一的輸入元件（Input、TextArea 或 Select），標籤會自動綁定。required 在標籤後加「＊」，不影響標籤名稱。 */
export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactElement }) {
  const field = <FieldContext value={{ label, required }}>{children}</FieldContext>;
  // 用 Astryx 的「預設必填」告訴報讀器這是必填，不加它的英文標記
  return required ? <FormLayoutContext value={requiredLayout}>{field}</FormLayoutContext> : field;
}
const requiredLayout = { direction: "vertical", defaultOptionality: "required" } as const;

/** 頂端列上的小型輸入欄，標籤在前 */
export function InlineField({ label, children }: { label: string; children: ReactElement }) {
  return <FieldContext value={{ label, inline: true }}>{children}</FieldContext>;
}

/** 標籤只給報讀器的欄位，用在旁邊已有文字說明的小欄位（例如每天的開店時間） */
export function HiddenLabelField({ label, children }: { label: string; children: ReactElement }) {
  return <FieldContext value={{ label, inline: true, hidden: true }}>{children}</FieldContext>;
}

/** 讀取外層 Field 的標籤與 Fieldset 的停用狀態 */
function useField(disabled = false) {
  const { label, inline, hidden, required } = useContext(FieldContext);
  const groupDisabled = useContext(DisabledContext);
  return { label, isLabelHidden: hidden, isDisabled: disabled || groupDisabled, "aria-required": required || undefined, containerClassName: inline ? "ui-inline-field" : required ? "ui-required" : undefined };
}

/** 原生輸入元素外面套 Astryx 的 Field，標籤與間距和其他欄位一致。 */
function NativeField({ field, id, children }: { field: ReturnType<typeof useField>; id: string; children: ReactNode }) {
  return (
    <AstryxField label={field.label} isLabelHidden={field.isLabelHidden} inputID={id} isDisabled={field.isDisabled} className={field.containerClassName}>
      {children}
    </AstryxField>
  );
}

const inputWidths = { sm: 120, md: 200 } as const;

/**
 * 單行輸入。文字用 Astryx TextInput；數字、日期與時間用原生元素：
 * NumberInput 要離開欄位才更新數值，也多一個空的 role="alert"；日期彈出視窗在 iOS 17 無法準確定位（ADR 0009）。
 */
export function Input({ type = "text", size, value, onChange, disabled, placeholder, maxLength, step, autoFocus, autoComplete }: {
  type?: "text" | "password" | "number" | "date" | "time" | "datetime-local";
  size?: keyof typeof inputWidths;
  value: string | number;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  step?: string;
  autoFocus?: boolean;
  autoComplete?: "username" | "current-password";
}) {
  const id = useId();
  const field = useField(disabled);
  if (type === "text" || type === "password") {
    return (
      <TextInput {...field} {...{ maxLength, autoComplete, autoCapitalize: autoComplete && "none" }} type={type} value={String(value)} onChange={(_, e) => onChange(e)}
        placeholder={placeholder} hasAutoFocus={autoFocus} width={size && inputWidths[size]} />
    );
  }
  return (
    <NativeField field={field} id={id}>
      <input id={id} className="ui-native" type={type} step={step} value={value} onChange={onChange}
        aria-required={field["aria-required"]} disabled={field.isDisabled} placeholder={placeholder} autoFocus={autoFocus} />
    </NativeField>
  );
}

export function TextArea({ value, onChange, rows, maxLength, placeholder }: {
  value: string;
  onChange: (e: ChangeEvent<HTMLTextAreaElement>) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
}) {
  return (
    <AstryxTextArea {...useField()} value={value} onChange={(_, e) => onChange(e)} rows={rows}
      htmlMaxLength={maxLength} placeholder={placeholder} />
  );
}

/** 單選選單。用原生 select：Astryx Selector 的選單在 iOS 17 無法準確定位（ADR 0009）。 */
export function Select({ options, placeholder, value, onChange, disabled }: {
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const field = useField(disabled);
  return (
    <NativeField field={field} id={id}>
      <select id={id} className="ui-native" value={value} onChange={onChange} aria-required={field["aria-required"]} disabled={field.isDisabled}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </NativeField>
  );
}

/** 單選按鈕，選項直接列出來，整列都可以點 */
export function RadioGroup({ legend, options, value, onChange }: {
  legend: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const name = useId();
  const disabled = useContext(DisabledContext);
  return (
    <fieldset className="ui-radios" disabled={disabled}>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <CheckboxInput label={label} value={checked} onChange={onChange} isDisabled={useContext(DisabledContext)} className="ui-checkbox" />;
}

/* 標籤與訊息 */

export type Tone = "neutral" | "ok" | "warn" | "danger" | "primary" | "gold" | "info";
const badgeVariants = { neutral: "neutral", ok: "success", warn: "warning", danger: "error", primary: "red", gold: "yellow", info: "blue" } as const;

/** 標籤維持內容寬度、不折行；一整句的說明（例如模擬 AI 標示）才允許換行，窄螢幕不會被切掉。 */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  const isSentence = textOf(children).length > 12;
  return <AstryxBadge variant={badgeVariants[tone]} label={children} className={`ui-badge${isSentence ? " ui-badge--sentence" : ""}`} />;
}

/** 單選的篩選標籤。一定有一個選中，再按一次選中的標籤不會取消。 */
export function Chips<T extends string>({ items, value, onChange, label }: {
  items: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <ToggleButtonGroup label={label} value={value} onChange={(v) => v !== null && onChange(v as T)} className="ui-chips">
      {items.map((i) => <ToggleButton key={i.value} value={i.value} label={i.label} />)}
    </ToggleButtonGroup>
  );
}

const bannerStatuses = { danger: "error", warn: "warning", ok: "success", info: "info" } as const;

/** 提示訊息。Banner 不會自己通知報讀器，所以這裡加 role：danger 立即唸出，其他等空檔再唸。 */
/** QR code：modules 是每一格是不是深色。底色固定白色並留 4 格空白，深色模式也掃得到 */
export function QrCode({ modules, label }: { modules: boolean[][]; label: string }) {
  const size = modules.length + 8;
  const path = modules.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join("");
  return (
    <svg className="ui-qr" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function Alert({ tone, children, items }: { tone: keyof typeof bannerStatuses; children: ReactNode; items?: string[] }) {
  return (
    <Banner role={tone === "danger" ? "alert" : "status"} status={bannerStatuses[tone]} title={children}
      description={items && items.length > 0 ? <BulletList items={items} /> : undefined} />
  );
}

/** 表格。畫面太窄時表格本身左右捲動，不把欄位內容擠成一字一行。children 是 TableRow。 */
/** 螢幕比這個寬度窄時，表格改成卡片；欄位越多越早換。兩欄的表格在手機上也放得下，不換。 */
const cardsBelow = (columns: number) => (columns >= 10 ? 1200 : columns >= 7 ? 1024 : columns >= 3 ? 768 : 0);

function useNarrowerThan(width: number): boolean {
  const query = `(width < ${width}px)`;
  return useSyncExternalStore((onChange) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, () => window.matchMedia(query).matches);
}

/** 欄位名稱。wideOnly 是次要欄位：直式平板（768–1023px）先不顯示，讓表格放得下；對應的 TableCell 也要加 wideOnly */
export type Column = string | { name: string; wideOnly: true };

/**
 * 表格。螢幕放不下時（例如直式的手機與平板），每一列改成一張卡片，欄位名稱寫在內容旁邊，不必左右捲動。
 * 改變 display 會讓瀏覽器丟掉表格的語意，所以明寫 role。
 */
export function Table({ head, numbered, pinLast, children }: {
  head: Column[];
  /** 第一欄是編號，用最小寬度 */
  numbered?: boolean;
  /** 最後一欄（操作）固定在右側，左右捲動時仍按得到 */
  pinLast?: boolean;
  children: ReactNode;
}) {
  const columns = head.map((h) => typeof h === "string" ? { name: h, wideOnly: false } : h);
  const cards = useNarrowerThan(cardsBelow(columns.filter((c) => !c.wideOnly).length));
  // 欄位名稱交給樣式，寫在每一格前面
  const labels = Object.fromEntries(columns.map((c, i) => [`--ui-col-${i + 1}`, JSON.stringify(c.name)])) as CSSProperties;
  return (
    <AstryxTable role="table" style={labels} density="compact" verticalAlign="top" className={["ui-table", cards && "ui-table--cards", numbered && "ui-table--numbered", pinLast && "ui-table--pin-last"].filter(Boolean).join(" ")}>
      <TableHeader role="rowgroup">
        <AstryxTableRow isHeaderRow role="row">{columns.map((c) => <TableHeaderCell key={c.name} scope="col" role="columnheader" className={c.wideOnly ? "ui-wide-only" : undefined}>{c.name}</TableHeaderCell>)}</AstryxTableRow>
      </TableHeader>
      <TableBody role="rowgroup">{children}</TableBody>
    </AstryxTable>
  );
}

export function TableRow({ children, testId }: { children: ReactNode; testId?: string }) {
  return <AstryxTableRow role="row" data-testid={testId}>{children}</AstryxTableRow>;
}

/** nowrap 用在日期、時間與編號，窄螢幕時不折行；wide 用在名稱與說明等較長的文字；wideOnly 見 Column */
export function TableCell({ children, nowrap, wide, wideOnly }: { children?: ReactNode; nowrap?: boolean; wide?: boolean; wideOnly?: boolean }) {
  return <AstryxTableCell role="cell" className={nowrap ? "ui-nowrap" : wide ? "ui-cell-wide" : wideOnly ? "ui-wide-only" : undefined}>{children}</AstryxTableCell>;
}

/** 一排篩選，放不下時左右滑動，不換行；一個畫面看得到更多內容。children 是 Chips 或 CheckChip */
export function ChipScroller({ children }: { children: ReactNode }) {
  return <div className="ui-chip-scroller">{children}</div>;
}

/** 圓角標籤樣式的勾選項，外觀與 Chips 一致，可以複選。 */
export function CheckChip({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="ui-chip ui-check-chip">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** 一組欄位。disabled 時其中所有輸入元件都不能操作。 */
export function Fieldset({ legend, required, disabled, children }: { legend?: string; required?: boolean; disabled?: boolean; children: ReactNode }) {
  const inherited = useContext(DisabledContext);
  return (
    <DisabledContext value={Boolean(disabled) || inherited}>
      <fieldset className="ui-fieldset" disabled={disabled}>
        {legend && <legend className={required ? "ui-required" : undefined}><Muted>{legend}</Muted></legend>}
        {children}
      </fieldset>
    </DisabledContext>
  );
}

/** 短欄位並排；767px 以下改成一欄。children 是 Field */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="ui-field-row">{children}</div>;
}

/** 清單上方的搜尋與篩選欄位，並排在同一列，放不下就換行。children 是 Field */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div className="ui-filter-row">{children}</div>;
}

/** 一排統計數字。children 是 Stat */
export function Stats({ label, testId, children }: { label: string; testId?: string; children: ReactNode }) {
  return <section className="ui-stats" aria-label={label} data-testid={testId}>{children}</section>;
}

/** 一個統計數字。ratio（0 到 1）畫成進度條，數字已寫在 note，所以進度條對報讀器隱藏 */
export function Stat({ label, value, note, ratio }: { label: string; value: string; note: string; ratio?: number | null }) {
  return (
    <div className="ui-stat">
      <Muted>{label}</Muted>
      <strong>{value}</strong>
      {ratio !== undefined && ratio !== null && (
        <span className="ui-stat-bar" aria-hidden="true"><span style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }} /></span>
      )}
      <Muted>{note}</Muted>
    </div>
  );
}

/** 表單的儲存列：表單還在畫面上時固定在底部，長表單不用捲到最後才能儲存。 */
export function SaveBar({ children }: { children: ReactNode }) {
  return <div className="ui-save-bar">{children}</div>;
}

export function BulletList({ items }: { items: string[] }) {
  return <ul className="ui-list">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
}

/* 版面 */

/** 會員端最上方的展示列。639px 以下收成一行 summary，點開才看到全部內容。 */
export function TopBar({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button type="button" className="ui-topbar-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{summary}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div id={id} className="ui-topbar" data-open={open}>{children}</div>
    </>
  );
}

/** 收合按鈕。選單的按鈕只在 767px 以下出現，由樣式決定。 */
function CollapseToggle({ label, summary, controls, isOpen, onToggle }: { label: string; summary?: string; controls: string; isOpen: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="ui-collapse-toggle" aria-expanded={isOpen} aria-controls={controls} onClick={onToggle}>
      <span>{label}{summary && <span className="ui-toggle-summary">：{summary}</span>}</span>
    </button>
  );
}

/**
 * 點鑽管理端外框：上方是選單。帳號與展示設定平常收合成右上角的按鈕，點開才顯示。
 * 767px 以下選單也收合成按鈕；選單與控制項只畫一次，收合只由樣式決定。
 */
export function AdminFrame({ brand, navLabel, links, exit, controlsLabel, controlsSummary, controls, children }: {
  brand: string;
  navLabel: string;
  links: { to: string; text: string; current: boolean }[];
  /** 離開管理端的連結，外觀是文字連結，不是選單項目 */
  exit: { to: string; text: string };
  controlsLabel: string;
  /** 寬度夠時接在標題後面，不點開也看得到目前的設定 */
  controlsSummary: string;
  controls: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState({ menu: false, controls: false });
  const [menuId, controlsId] = [useId(), useId()];
  const closeMenu = () => setOpen((o) => ({ ...o, menu: false }));
  return (
    <div className="ui-admin">
      <header className="ui-admin-bar">
        <strong>{brand}</strong>
        <CollapseToggle label="選單" controls={menuId} isOpen={open.menu} onToggle={() => setOpen((o) => ({ ...o, menu: !o.menu }))} />
        <nav id={menuId} className="ui-admin-menu ui-collapsible" data-open={open.menu} aria-label={navLabel} onClick={closeMenu}>
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="ui-admin-menu-item" aria-current={l.current ? "page" : undefined}>{l.text}</Link>
          ))}
          <Link to={exit.to} className="ui-admin-exit">{exit.text}</Link>
        </nav>
        <section className="ui-controls" aria-label={controlsLabel}>
          <CollapseToggle label={controlsLabel} summary={controlsSummary} controls={controlsId} isOpen={open.controls}
            onToggle={() => setOpen((o) => ({ ...o, controls: !o.controls }))} />
          <div id={controlsId} className="ui-controls-items" data-open={open.controls}>{controls}</div>
        </section>
      </header>
      <main className="ui-wide"><SiteNameContext value="UUPON 點鑽管理端">{children}</SiteNameContext></main>
    </div>
  );
}

/** 管理端登入前的外框：沒有選單，內容置中 */
export function AdminLoginFrame({ children }: { children: ReactNode }) {
  return <div className="ui-admin"><main className="ui-login"><SiteNameContext value="UUPON 點鑽管理端">{children}</SiteNameContext></main></div>;
}

/** 分頁圖示：24×24 的線條圖，旁邊一定有文字，所以對報讀器隱藏。 */
const tabIcons = {
  home: "M3 11 12 3l9 8M5.5 9.5V20h13V9.5M10 20v-6h4v6",
  activity: "M5 21V4M5 4h13l-3 4.5L18 13H5",
  survey: "M8 4.5H5.5V21h13V4.5H16M8 3h8v4H8zM8.5 14l2.5 2.5 4.5-5",
  rewards: "M3.5 8.5h17v4h-17zM5 12.5V21h14v-8.5M12 8.5V21M12 8.5C9 8.5 7 7.5 7 5.5S10.5 3 12 8.5C13.5 3 17 3.5 17 5.5S15 8.5 12 8.5",
  me: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M4 21c0-4 3.5-6 8-6s8 2 8 6",
} as const;

const bellIcon = "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4";

const searchIcon = "M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14M15.5 15.5 21 21";

/** 集點格：total 格，前 count 格打勾 */
export function Stamps({ count, total, label }: { count: number; total: number; label: string }) {
  return (
    <div className="ui-stamps" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => <span key={i} data-done={i < count || undefined}>{i < count ? "✓" : i + 1}</span>)}
    </div>
  );
}

export interface MonthBar { id: string; start: number; end: number; lane: number; continuesBefore: boolean; continuesAfter: boolean; label: string; tone: Tone }
export interface MonthWeek { days: { date: string; day: number; outside: boolean; today: boolean }[]; bars: MonthBar[] }

/** 月曆：每週一排日期，活動是橫跨日期的長條。手機與直式平板的格子太小，改顯示 list。 */
export function MonthCalendar({ label, weekdays, weeks, onPick, list }: {
  label: string; weekdays: string[]; weeks: MonthWeek[]; onPick: (id: string) => void; list: ReactNode;
}) {
  const narrow = useNarrowerThan(1024);
  if (narrow) return list;
  return (
    <section className="ui-month" aria-label={label}>
      <div className="ui-month-head" aria-hidden="true">{weekdays.map((d) => <span key={d}>{d}</span>)}</div>
      {weeks.map((week) => (
        <div className="ui-month-week" key={week.days[0].date}>
          {week.days.map((d, i) => (
            <div key={d.date} className="ui-month-day" data-outside={d.outside || undefined} data-today={d.today || undefined} style={{ gridColumn: i + 1 }}>
              <time dateTime={d.date} aria-current={d.today ? "date" : undefined}>{d.day}</time>
            </div>
          ))}
          {week.bars.map((b) => (
            <button key={b.id} type="button" className="ui-month-bar" data-tone={b.tone} title={b.label} aria-label={b.label}
              data-before={b.continuesBefore || undefined} data-after={b.continuesAfter || undefined}
              style={{ gridColumn: `${b.start + 1} / ${b.end + 2}`, gridRow: b.lane + 2 }} onClick={() => onPick(b.id)}>{b.label}</button>
          ))}
        </div>
      ))}
    </section>
  );
}

export interface TimelineRow { name: string; bars: (MonthBar & { description: string })[] }

/**
 * 時間軸：一列一個品牌，活動是橫跨日期的長條，看得出重疊與空檔。ticks 是日期刻度，today 是今天在第幾天（不在範圍內是 null）。
 * 767px 以下寬度不夠，時間軸自己左右滑動，品牌名稱固定在左邊；一開始就滑到今天。
 */
export function Timeline({ label, days, ticks, today, rows, onPick }: {
  label: string; days: number; ticks: { day: number; text: string }[]; today: number | null; rows: TimelineRow[]; onPick: (id: string) => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    const track = el?.querySelector<HTMLElement>(".ui-timeline-track");
    if (el && track) el.scrollLeft = today === null ? 0 : Math.max(0, (today / days) * track.offsetWidth - 48);
  }, [today, days]);
  const column = (start: number, end: number) => ({ gridColumn: `${start + 1} / ${end + 2}` });
  return (
    <section className="ui-timeline" aria-label={label} ref={box} style={{ "--ui-days": days } as CSSProperties}>
      <div className="ui-timeline-row" aria-hidden="true">
        <strong>品牌</strong>
        <div className="ui-timeline-track">{ticks.map((t) => <span key={t.day} style={column(t.day, Math.min(days - 1, t.day + 6))}>{t.text}</span>)}</div>
      </div>
      {rows.map((row) => (
        <div className="ui-timeline-row" key={row.name}>
          <strong>{row.name}</strong>
          <div className="ui-timeline-track">
            {row.bars.map((b) => (
              <button key={b.id} type="button" className="ui-month-bar" data-tone={b.tone} title={b.description} aria-label={b.description}
                data-before={b.continuesBefore || undefined} data-after={b.continuesAfter || undefined}
                style={{ ...column(b.start, b.end), gridRow: b.lane + 1 }} onClick={() => onPick(b.id)}><span>{b.label}</span></button>
            ))}
            {today !== null && <span className="ui-timeline-today" style={{ insetInlineStart: `${((today + 0.5) / days) * 100}%` }} aria-hidden="true" />}
          </div>
        </div>
      ))}
    </section>
  );
}

/**
 * 會員端外框。639px 以下導覽固定在底部，以上放到內容上方；兩者是同一份導覽，位置只由樣式決定。
 * 目前分頁由頁面決定，因為子頁的網址不一定以分頁網址開頭。
 */
export function MemberFrame({ children, tabs, scene, motion, search, notifications }: {
  children: ReactNode;
  /** 頁首風景的場景 */
  scene: SceneName;
  /** 頁首風景怎麼動；子頁不傳，維持靜止 */
  motion?: SceneMotion;
  tabs: { to: string; text: string; icon: keyof typeof tabIcons; current: boolean }[];
  /** 智慧搜尋的入口，在通知左邊 */
  search: { to: string; current: boolean };
  /** 右上方的通知入口，和頁面的第一列（標題或返回連結）並排；unread 是未讀則數 */
  notifications: { to: string; unread: number; current: boolean };
}) {
  const { to, unread, current } = notifications;
  const navigate = useNavigate();
  const opened = (useLocation().state as { bell?: boolean } | null)?.bell === true;
  return (
    <>
      <nav className="ui-tabbar" aria-label="會員端導覽">
        {tabs.map((t) => (
          <Link key={t.to} to={t.to} aria-current={t.current ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={tabIcons[t.icon]} /></svg>
            <span>{t.text}</span>
          </Link>
        ))}
      </nav>
      <main className="ui-member">
        <Scenery scene={scene} motion={motion} />
        <Link className="ui-search" to={search.to} aria-current={search.current ? "page" : undefined} aria-label="智慧搜尋">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={searchIcon} /></svg>
        </Link>
        {/* 在通知頁再按一次就關閉：回到打開通知之前的頁面；直接開啟通知網址時沒有上一頁，回首頁 */}
        <Link className="ui-bell" to={current ? "/" : to} state={current ? undefined : { bell: true }} aria-current={current ? "page" : undefined}
          onClick={(e) => { if (current && opened) { e.preventDefault(); navigate(-1); } }}
          aria-label={current ? "關閉通知" : unread ? `通知，${unread} 則未讀` : "通知"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={bellIcon} /></svg>
          {unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
        </Link>
        {children}
      </main>
    </>
  );
}

/**
 * 主內容加側欄。1024px 以上側欄固定在右邊，以下移到主內容上方。
 * 側欄在原始碼中排在前面，只畫一次；鍵盤與報讀器會先到側欄。
 */
export function SideLayout({ side, sideLabel, label, children }: {
  side: ReactNode;
  sideLabel: string;
  /** 主內容的名稱，給報讀器用 */
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="ui-side-layout">
      <section className="ui-side" aria-label={sideLabel}>{side}</section>
      <section aria-label={label}>{children}</section>
    </div>
  );
}

const chartColors = ["blue", "orange", "green", "purple", "cyan", "red", "brown", "pink", "indigo", "teal"];
const chartColor = (index: number) => `var(--color-data-categorical-${chartColors[index % chartColors.length]})`;

/** 圖像為輔助，完整資料由可讀的文字清單提供。 */
export function DistributionChart({ title, caption, data, initial, unit }: {
  title: string;
  caption?: string;
  data: { total: number; rows: { label: string; count: number; percent: number }[] };
  initial: "bar" | "pie";
  unit: string;
}) {
  const [mode, setMode] = useState(initial);
  const { rows, total } = data;
  let end = 0;
  const slices = rows.map(({ count }, i) => {
    const start = end;
    end += count / total;
    return `${chartColor(i)} ${start}turn ${end}turn`;
  });
  return (
    <figure aria-label={title} className="ui-distribution">
      <Stack gap={8}>
        <Row align="between">
          <strong>{title}</strong>
          {total > 0 && <Chips label={`${title}圖型`} value={mode} onChange={setMode}
            items={[{ value: "bar", label: "柱狀圖" }, { value: "pie", label: "圓餅圖" }]} />}
        </Row>
        {caption && <Muted>{caption}</Muted>}
        {total === 0 ? <Muted>目前沒有可統計的資料。</Muted> : (
          <div className="ui-distribution-body">
            {mode === "pie" && <div aria-hidden="true" className="ui-distribution-pie"
              style={{ background: `conic-gradient(${slices.join(",")})` }} />}
            <ul>
              {rows.map(({ label, count, percent }, i) => (
                <li key={i}>
                  <div>
                    <span><i aria-hidden="true" style={{ background: chartColor(i) }} />{label}</span>
                    <strong>{count} {unit}（{percent}%）</strong>
                  </div>
                  {mode === "bar" && <div aria-hidden="true" className="ui-distribution-track">
                    <span style={{ width: `${count / total * 100}%`, background: chartColor(i) }} />
                  </div>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Stack>
    </figure>
  );
}
