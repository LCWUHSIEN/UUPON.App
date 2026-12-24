import type { StoredStatus } from "./lifecycle";

const DAY_MS = 86_400_000;

/** 日期（YYYY-MM-DD）加上天數 */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 兩個日期相差幾天；to 較晚時是正數 */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** 活動期間的天數，含開始日與結束日 */
export const periodDays = (startDate: string, endDate: string): number => daysBetween(startDate, endDate) + 1;

/** 期間快捷選項（天，含首尾） */
export const periodPresets = [7, 14, 30] as const;

export interface Schedule {
  /** 會員開始看得到的日期；null 表示和開始日同一天 */
  publishDate: string | null;
  /** 會員開始可以參加的日期 */
  startDate: string | null;
  endDate: string | null;
}

/** 實際的發布日：沒有另外指定時就是開始日 */
export const effectivePublishDate = (s: Schedule): string | null => s.publishDate ?? s.startDate;

/** 開始日已過才核准時的處理方式 */
export const lateStartOptions = ["start-today", "shift"] as const;
export type LateStart = (typeof lateStartOptions)[number];

export const isStartPassed = (s: Schedule, today: string): boolean => s.startDate !== null && s.startDate < today;

/**
 * 開始日已過才核准時調整期間：start-today 從今天開始、結束日不變；shift 整段順延，天數不變。
 * 兩種都從今天開始看得到。開始日還沒過就不調整。
 */
export function rescheduleLateStart<T extends Schedule>(s: T, today: string, option: LateStart): T {
  if (!isStartPassed(s, today)) return s;
  const endDate = option === "shift" && s.endDate ? addDays(s.endDate, daysBetween(s.startDate!, today)) : s.endDate;
  return { ...s, publishDate: null, startDate: today, endDate };
}

/** 發布日前幾天開始提醒還沒核准的活動 */
export const APPROVAL_REMINDER_DAYS = 3;
export type ApprovalUrgency = "soon" | "overdue";
export const approvalUrgencyLabels: Record<ApprovalUrgency, string> = { soon: "即將逾期", overdue: "已過發布日" };

/** 待審核的活動離發布日很近，或已經過了發布日 */
export function approvalUrgency(c: Schedule & { status: StoredStatus }, today: string): ApprovalUrgency | null {
  const publishDate = effectivePublishDate(c);
  if (c.status !== "pending" || !publishDate) return null;
  const days = daysBetween(today, publishDate);
  if (days < 0) return "overdue";
  return days <= APPROVAL_REMINDER_DAYS ? "soon" : null;
}

/** 核准後會發生什麼事，例如「將於 2026-12-28 發布，2026-12-31 開始」 */
export function publishPlan(s: Schedule, today: string): string {
  const publishDate = effectivePublishDate(s);
  if (!publishDate || !s.startDate) return "";
  if (publishDate > today) {
    return publishDate === s.startDate ? `將於 ${publishDate} 發布並開始` : `將於 ${publishDate} 發布，${s.startDate} 開始`;
  }
  return s.startDate > today ? `會立即發布，${s.startDate} 開始` : "會立即發布並開始";
}
