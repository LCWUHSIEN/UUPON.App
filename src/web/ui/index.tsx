import {
  Children,
  createContext,
  useContext,
  useId,
  type AnchorHTMLAttributes,
  type ChangeEvent,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { Link, NavLink } from "react-router-dom";
import { Badge as AstryxBadge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { Card as AstryxCard } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Field as AstryxField } from "@astryxdesign/core/Field";
import { Grid as AstryxGrid } from "@astryxdesign/core/Grid";
import { Heading as AstryxHeading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link as AstryxLink, LinkProvider } from "@astryxdesign/core/Link";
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
import { VStack } from "@astryxdesign/core/VStack";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "./theme/uupon.css";
import "./ui.css";
import { uuponTheme } from "./theme/uupon";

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

/* 排版 */

/** 頁面用的間距（px）對應到 Astryx 的間距級距；一級是 4px。 */
const gapSteps = { 4: 1, 6: 1.5, 8: 2, 12: 3, 16: 4 } as const;
export type Gap = keyof typeof gapSteps;

export function Stack({ children, gap = 12 }: { children: ReactNode; gap?: Gap }) {
  return <VStack gap={gapSteps[gap]}>{children}</VStack>;
}

/** 橫排。align="end" 時內容靠右，主要按鈕放在最右邊，方便右手拇指點按。 */
export function Row({ children, gap = 8, align = "start" }: { children: ReactNode; gap?: Gap; align?: "start" | "end" }) {
  return <HStack gap={gapSteps[gap]} wrap="wrap" vAlign="center" hAlign={align}>{children}</HStack>;
}

/** 卡片格線。欄數由可用寬度自動決定，最多 max 欄。 */
export function Grid({ children, minWidth = 220, max }: { children: ReactNode; minWidth?: number; max?: number }) {
  return <AstryxGrid columns={{ minWidth, max }} gap={3}>{children}</AstryxGrid>;
}

export function Heading({ level, id, children }: { level: 1 | 2 | 3; id?: string; children: ReactNode }) {
  return <AstryxHeading level={level} id={id} className="ui-block-text">{children}</AstryxHeading>;
}

/** 一段內文 */
export function Text({ children }: { children: ReactNode }) {
  return <AstryxText as="p" display="block" className="ui-block-text">{children}</AstryxText>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <AstryxText type="supporting" color="secondary">{children}</AstryxText>;
}

/** 卡片。有 to 時整張可點，label 是卡片標題，也是報讀器唸出的連結名稱；這種卡片裡不要再放其他連結。 */
export function Card({ children, featured, testId, ...link }: {
  children: ReactNode;
  featured?: boolean;
  testId?: string;
} & ({ to: string; label: string } | { to?: undefined; label?: undefined })) {
  const props = { className: featured ? "ui-card--featured" : undefined, "data-testid": testId, padding: 4, children } as const;
  return link.to === undefined ? <AstryxCard {...props} /> : <ClickableCard href={link.to} label={link.label} {...props} />;
}

/* 按鈕與連結 */

export type ButtonVariant = "default" | "primary" | "danger";
const buttonVariants = { default: "secondary", primary: "primary", danger: "destructive" } as const;

export function Button({ variant = "default", size = "md", type = "button", disabled = false, onClick, children }: {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  children: ReactNode;
}) {
  const groupDisabled = useContext(DisabledContext);
  return (
    <AstryxButton label={textOf(children)} variant={buttonVariants[variant]} size={size} type={type}
      isDisabled={disabled || groupDisabled} onClick={onClick} className={size === "lg" ? "ui-button--lg" : undefined} />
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
  return <AstryxLink href={to} type="inherit" hasUnderline>{children}</AstryxLink>;
}

/* 表單 */

/** 外層 Fieldset 停用時，讓裡面的 Astryx 元件一起停用；原生 fieldset 的 disabled 不會改變它們的外觀與狀態。 */
const DisabledContext = createContext(false);

/** Field 把標籤交給裡面的輸入元件，由輸入元件連同標籤一起畫。 */
const FieldContext = createContext<{ label: string; inline?: boolean }>({ label: "" });

/** 欄位標籤。children 是單一的輸入元件（Input、TextArea 或 Select），標籤會自動綁定。 */
export function Field({ label, children }: { label: string; children: ReactElement }) {
  return <FieldContext value={{ label }}>{children}</FieldContext>;
}

/** 頂端列上的小型輸入欄，標籤在前 */
export function InlineField({ label, children }: { label: string; children: ReactElement }) {
  return <FieldContext value={{ label, inline: true }}>{children}</FieldContext>;
}

/** 讀取外層 Field 的標籤與 Fieldset 的停用狀態 */
function useField(disabled = false) {
  const { label, inline } = useContext(FieldContext);
  const groupDisabled = useContext(DisabledContext);
  return { label, isDisabled: disabled || groupDisabled, containerClassName: inline ? "ui-inline-field" : undefined };
}

/** 原生輸入元素外面套 Astryx 的 Field，標籤與間距和其他欄位一致。 */
function NativeField({ field, id, children }: { field: ReturnType<typeof useField>; id: string; children: ReactNode }) {
  return (
    <AstryxField label={field.label} inputID={id} isDisabled={field.isDisabled} className={field.containerClassName}>
      {children}
    </AstryxField>
  );
}

const inputWidths = { sm: 120, md: 200 } as const;

/**
 * 單行輸入。文字用 Astryx TextInput；數字、日期與時間用原生元素：
 * NumberInput 要離開欄位才更新數值，也多一個空的 role="alert"；日期彈出視窗在 iOS 17 無法準確定位（ADR 0009）。
 */
export function Input({ type = "text", size, value, onChange, disabled, placeholder, maxLength, step, autoFocus }: {
  type?: "text" | "number" | "date" | "time" | "datetime-local";
  size?: keyof typeof inputWidths;
  value: string | number;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  step?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const field = useField(disabled);
  if (type === "text") {
    return (
      <TextInput {...field} {...{ maxLength }} value={String(value)} onChange={(_, e) => onChange(e)}
        placeholder={placeholder} hasAutoFocus={autoFocus} width={size && inputWidths[size]} />
    );
  }
  return (
    <NativeField field={field} id={id}>
      <input id={id} className="ui-native" type={type} step={step} value={value} onChange={onChange}
        disabled={field.isDisabled} placeholder={placeholder} autoFocus={autoFocus} />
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
      <select id={id} className="ui-native" value={value} onChange={onChange} disabled={field.isDisabled}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </NativeField>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <CheckboxInput label={label} value={checked} onChange={onChange} isDisabled={useContext(DisabledContext)} className="ui-checkbox" />;
}

/* 標籤與訊息 */

export type Tone = "neutral" | "ok" | "warn" | "danger" | "primary";
const badgeVariants = { neutral: "neutral", ok: "success", warn: "warning", danger: "error", primary: "orange" } as const;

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

const bannerStatuses = { danger: "error", warn: "warning", ok: "success" } as const;

/** 提示訊息。Banner 不會自己通知報讀器，所以這裡加 role：danger 立即唸出，其他等空檔再唸。 */
export function Alert({ tone, children, items }: { tone: "danger" | "warn" | "ok"; children: ReactNode; items?: string[] }) {
  return (
    <Banner role={tone === "danger" ? "alert" : "status"} status={bannerStatuses[tone]} title={children}
      description={items && items.length > 0 ? <BulletList items={items} /> : undefined} />
  );
}

/** 表格。畫面太窄時表格本身左右捲動，不把欄位內容擠成一字一行。children 是 TableRow。 */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <AstryxTable density="compact" verticalAlign="top" className="ui-table">
      <TableHeader>
        <AstryxTableRow isHeaderRow>{head.map((h) => <TableHeaderCell key={h} scope="col">{h}</TableHeaderCell>)}</AstryxTableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </AstryxTable>
  );
}

export function TableRow({ children }: { children: ReactNode }) {
  return <AstryxTableRow>{children}</AstryxTableRow>;
}

export function TableCell({ children, colSpan }: { children?: ReactNode; colSpan?: number }) {
  return <AstryxTableCell colSpan={colSpan}>{children}</AstryxTableCell>;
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
export function Fieldset({ legend, disabled, children }: { legend?: string; disabled?: boolean; children: ReactNode }) {
  const inherited = useContext(DisabledContext);
  return (
    <DisabledContext value={Boolean(disabled) || inherited}>
      <fieldset className="ui-fieldset" disabled={disabled}>
        {legend && <legend><Muted>{legend}</Muted></legend>}
        {children}
      </fieldset>
    </DisabledContext>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return <ul className="ui-list">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
}

/* 版面 */

export function TopBar({ children }: { children: ReactNode }) {
  return <div className="ui-topbar">{children}</div>;
}

export function NavLinks({ label, links }: { label: string; links: { to: string; text: string; end?: boolean }[] }) {
  return (
    <nav className="ui-nav" aria-label={label}>
      {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end}>{l.text}</NavLink>)}
    </nav>
  );
}

/** 會員端外框。目前分頁由頁面決定，因為子頁的網址不一定以分頁網址開頭。 */
export function PhoneLayout({ children, tabs }: { children: ReactNode; tabs: { to: string; text: string; current: boolean }[] }) {
  return (
    <>
      <main className="ui-phone">{children}</main>
      <nav className="ui-tabbar" aria-label="會員端導覽">
        {tabs.map((t) => <Link key={t.to} to={t.to} aria-current={t.current ? "page" : undefined}>{t.text}</Link>)}
      </nav>
    </>
  );
}

export function WideLayout({ children }: { children: ReactNode }) {
  return <main className="ui-wide">{children}</main>;
}
