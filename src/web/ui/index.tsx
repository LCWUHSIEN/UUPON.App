import {
  cloneElement,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Link, NavLink } from "react-router-dom";
import { Theme } from "@astryxdesign/core/theme";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "./theme/uupon.css";
import "./ui.css";
import { uuponTheme } from "./theme/uupon";

/* 介面元件。頁面只使用這裡的元件；只有這個資料夾可以引用 @astryxdesign/*（ADR 0009）。 */

/** 包在整個 App 外面，提供 UUPON 主題。只做淺色，不跟隨系統的深色模式。 */
export function AppTheme({ children }: { children: ReactNode }) {
  return <Theme theme={uuponTheme} mode="light">{children}</Theme>;
}

export function Stack({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  return <div className="ui-stack" style={{ ["--gap" as string]: `${gap}px` }}>{children}</div>;
}

/** 橫排。align="end" 時內容靠右，主要按鈕放在最右邊，方便右手拇指點按。 */
export function Row({ children, gap = 8, align = "start" }: { children: ReactNode; gap?: number; align?: "start" | "end" }) {
  return <div className={`ui-row${align === "end" ? " ui-row--end" : ""}`} style={{ ["--gap" as string]: `${gap}px` }}>{children}</div>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="ui-muted">{children}</span>;
}

export function Card({ children, to, featured, testId }: { children: ReactNode; to?: string; featured?: boolean; testId?: string }) {
  const className = `ui-card${to ? " ui-card--link" : ""}${featured ? " ui-card--featured" : ""}`;
  return to ? (
    <Link className={className} to={to} data-testid={testId}>{children}</Link>
  ) : (
    <div className={className} data-testid={testId}>{children}</div>
  );
}

export type ButtonVariant = "default" | "primary" | "danger";
export function Button({ variant = "default", size = "md", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "md" | "lg";
}) {
  return <button type="button" {...props} className={`ui-button ui-button--${variant}${size === "lg" ? " ui-button--lg" : ""}`} />;
}

/** 欄位標籤。children 必須是單一的輸入元件，會自動以 id 綁定標籤。 */
export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

export function Input({ size: width, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: "sm" | "md" }) {
  return <input {...props} className={`ui-input${width ? ` ui-input--${width}` : ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className="ui-input" />;
}

export function Select({ options, placeholder, ...props }: SelectHTMLAttributes<HTMLSelectElement> & {
  options: readonly { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <select {...props} className="ui-input">
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export type Tone = "neutral" | "ok" | "warn" | "danger" | "primary";
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`ui-badge ui-badge--${tone}`}>{children}</span>;
}

export function Chips<T extends string>({ items, value, onChange, label }: {
  items: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="ui-chips" role="group" aria-label={label}>
      {items.map((i) => (
        <button key={i.value} type="button" className="ui-chip" aria-pressed={i.value === value} onClick={() => onChange(i.value)}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Alert({ tone, children, items }: { tone: "danger" | "warn" | "ok"; children: ReactNode; items?: string[] }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`ui-alert ui-alert--${tone}`}>
      {children}
      {items && items.length > 0 && <BulletList items={items} />}
    </div>
  );
}

/** 表格。畫面太窄時表格本身左右捲動，不把欄位內容擠成一字一行。 */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="ui-grid">{children}</div>;
}

export function ButtonLink({ to, children, variant = "default" }: { to: string; children: ReactNode; variant?: ButtonVariant }) {
  return <Link className={`ui-button ui-button--${variant}`} to={to}>{children}</Link>;
}

/** 開新分頁的外部連結，外觀同按鈕（例如地圖導航） */
export function ExternalButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="ui-button ui-button--default" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="ui-checkbox">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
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
  return (
    <fieldset className="ui-fieldset" disabled={disabled}>
      {legend && <legend className="ui-muted">{legend}</legend>}
      {children}
    </fieldset>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return <ul className="ui-list">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
}

/* 版面 */

export function TopBar({ children }: { children: ReactNode }) {
  return <div className="ui-topbar">{children}</div>;
}

/** 頂端列上的小型輸入欄，標籤在前 */
export function InlineField({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <span className="ui-inline-field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </span>
  );
}

export function NavLinks({ label, links }: { label: string; links: { to: string; text: string; end?: boolean }[] }) {
  return (
    <nav className="ui-row" aria-label={label}>
      {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end}>{l.text}</NavLink>)}
    </nav>
  );
}

export function PhoneLayout({ children, tabs }: { children: ReactNode; tabs: { to: string; text: string; end?: boolean }[] }) {
  return (
    <>
      <main className="ui-phone">{children}</main>
      <nav className="ui-tabbar" aria-label="會員端導覽">
        {tabs.map((t) => <NavLink key={t.to} to={t.to} end={t.end}>{t.text}</NavLink>)}
      </nav>
    </>
  );
}

export function WideLayout({ children }: { children: ReactNode }) {
  return <main className="ui-wide">{children}</main>;
}
