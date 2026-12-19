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
import { Link } from "react-router-dom";
import "./ui.css";

/* 自寫的介面元件。頁面只使用這裡的元件，之後導入 Astryx 時主要替換這個資料夾。 */

export function Stack({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  return <div className="ui-stack" style={{ ["--gap" as string]: `${gap}px` }}>{children}</div>;
}

export function Row({ children, gap = 8 }: { children: ReactNode; gap?: number }) {
  return <div className="ui-row" style={{ ["--gap" as string]: `${gap}px` }}>{children}</div>;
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

type ButtonVariant = "default" | "primary" | "danger";
export function Button({ variant = "default", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button type="button" {...props} className={`ui-button ui-button--${variant}`} />;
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

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className="ui-input" />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className="ui-input" />;
}

export function Select({ options, placeholder, ...props }: SelectHTMLAttributes<HTMLSelectElement> & {
  options: { value: string; label: string }[];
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

export function Alert({ tone, children }: { tone: "danger" | "warn" | "ok"; children: ReactNode }) {
  return <div role={tone === "danger" ? "alert" : "status"} className={`ui-alert ui-alert--${tone}`}>{children}</div>;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <table className="ui-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="ui-grid">{children}</div>;
}
