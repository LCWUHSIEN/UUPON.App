import type { CampaignDraft, Violation } from "../shared/campaign";
import type { DisplayStatus, StoredStatus } from "../shared/lifecycle";
import type { WeeklyHours } from "../shared/hours";
import type { TemplateField } from "../shared/templates";

export class ApiError extends Error {
  constructor(message: string, readonly violations: Violation[] = [], readonly status?: number) {
    super(message);
  }
}

export const SERVER_UNREACHABLE = "無法連線到伺服器，請確認伺服器已啟動後再試一次。";

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  let data: { error?: string; violations?: Violation[] };
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? "GET",
      headers: { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    data = await res.json();
  } catch {
    // 連不上或回應不是 JSON（例如後端停止、代理伺服器回錯誤頁）
    throw new ApiError(SERVER_UNREACHABLE);
  }
  if (!res.ok) throw new ApiError(data.error ?? "發生錯誤", data.violations ?? [], res.status);
  return data as T;
}

export interface Category { id: string; name: string }
export interface Brand { id: string; name: string; categoryId: string; description: string }
export interface Product { id: string; brandId: string; name: string; description: string }
export interface Audience { id: string; name: string; description: string }
export interface Store { id: string; brandId: string; name: string; address: string; lat: number | null; lng: number | null; hours: WeeklyHours }
export interface TemplateInfo { id: string; name: string; maxDays: number; minReward: number; maxReward: number; fields: TemplateField[] }

export interface Campaign extends CampaignDraft {
  id: string;
  status: StoredStatus;
  displayStatus: DisplayStatus;
  returnReason: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface LogEntry { at: string; actor: string; action: string; detail: string }
export interface CampaignDetail { campaign: Campaign; violations: Violation[]; log: LogEntry[] }

export interface MemberBrand { id: string; name: string; category: Category; description: string }
export interface MemberCampaign {
  id: string;
  name: string;
  copy: string;
  templateId: string | null;
  reward: number | null;
  startDate: string;
  endDate: string;
  placement: CampaignDraft["placement"];
  stores: { id: string; name: string }[];
  brand: MemberBrand;
}
/** 已完成的任務：完成時間為實際時間 */
export interface CompletedTask extends MemberCampaign { completedAt: string; pointsEarned: number }
export interface MemberStore { id: string; brandId: string; name: string; address: string; hours: WeeklyHours; openNow: boolean }
