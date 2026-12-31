import type { CampaignDraft, Violation } from "../shared/campaign";
import type { DisplayStatus, StoredStatus } from "../shared/lifecycle";
import type { WeeklyHours } from "../shared/hours";
import type { Role } from "../shared/roles";
import type { AiFailureReason } from "../shared/system-issues";
import type { FieldSources } from "../shared/campaign-plan";
import type { RedemptionItem } from "../shared/redemption";
import type { SmartSearchResult } from "../shared/smart-search";
import type { TaskEligibility } from "../shared/task-verification";
import type { ApprovalUrgency } from "../shared/schedule";
import type { TemplateField } from "../shared/templates";
import { currentMemberId } from "./memberIdentity";

export class ApiError extends Error {
  constructor(message: string, readonly violations: Violation[] = [], readonly status?: number, readonly aiReason?: AiFailureReason) {
    super(message);
  }
}

export const SERVER_UNREACHABLE = "無法連線到伺服器，請確認伺服器已啟動後再試一次。";

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  let data: { error?: string; violations?: Violation[]; aiReason?: AiFailureReason };
  try {
    res = await fetch(`/api${path}`, init);
    data = await res.json();
  } catch {
    // 連不上或回應不是 JSON（例如後端停止、代理伺服器回錯誤頁）
    throw new ApiError(SERVER_UNREACHABLE);
  }
  if (!res.ok) throw new ApiError(data.error ?? "發生錯誤", data.violations ?? [], res.status, data.aiReason);
  return data as T;
}

/** 管理端的操作者與展示用角色 */
export interface OperatorIdentity { name: string; role: Role }

/** 用標頭傳送，供權限判斷與操作紀錄使用；標頭不能放中文，所以名稱先編碼 */
const operatorHeader = (operator?: OperatorIdentity): Record<string, string> =>
  operator === undefined ? {} : { "x-operator": encodeURIComponent(operator.name), "x-role": operator.role };

/** 會員端的請求帶上目前的示範會員 */
const memberHeader = (path: string): Record<string, string> => (path.startsWith("/member/") ? { "x-member": currentMemberId() } : {});

export const api = <T>(path: string, init?: { method?: string; body?: unknown; operator?: OperatorIdentity }): Promise<T> =>
  send(path, {
    method: init?.method ?? "GET",
    headers: { "content-type": "application/json", ...memberHeader(path), ...operatorHeader(init?.operator) },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });

/** 送出含檔案的表單；內容類型由瀏覽器決定 */
export const sendForm = <T>(path: string, form: FormData, operator: OperatorIdentity): Promise<T> =>
  send(path, { method: "POST", headers: operatorHeader(operator), body: form });

/** 上傳圖片：請求內容就是圖片檔 */
export const uploadImage = <T>(path: string, image: Blob, operator: OperatorIdentity): Promise<T> =>
  send(path, { method: "PUT", headers: { "content-type": image.type, ...operatorHeader(operator) }, body: image });

export interface Category { id: string; name: string }
export interface Brand { id: string; name: string; categoryId: string; description: string; logoUrl: string | null; photoUrl: string | null }
export interface Product { id: string; brandId: string; name: string; description: string; photoUrl: string | null }
export interface Audience { id: string; name: string; description: string }
export interface Store { id: string; brandId: string; name: string; address: string; lat: number | null; lng: number | null; hours: WeeklyHours }
export interface TemplateInfo { id: string; name: string; maxDays: number; minReward: number; maxReward: number; fields: TemplateField[] }

export interface Campaign extends CampaignDraft {
  id: string;
  status: StoredStatus;
  displayStatus: DisplayStatus;
  approvalUrgency: ApprovalUrgency | null;
  returnReason: string | null;
  createdAt: string;
  updatedAt: string;
}
/** 活動清單的一列；responseCount 是品牌問卷的回覆數，其他任務是 null */
export interface CampaignListItem extends Campaign { responseCount: number | null; /** 通過驗證的完成人數 */ passedCount: number; /** 從文件產生時，同一次產生的編號 */ planId: string | null }
export interface LogEntry { at: string; actor: string; action: string; detail: string }
export interface CampaignSource { planId: string; files: string[]; fields: FieldSources }
export interface CampaignDetail { campaign: Campaign; violations: Violation[]; log: LogEntry[]; /** 展示時間的日期 */ today: string; /** 從文件產生時，每個欄位的依據 */ source: CampaignSource | null }

export interface MemberBrand { id: string; name: string; category: Category; description: string; logoUrl: string | null; photoUrl: string | null }
export interface MemberCampaign {
  id: string;
  name: string;
  copy: string;
  templateId: string | null;
  reward: number | null;
  startDate: string;
  endDate: string;
  /** 看得到但還沒到開始日 */
  upcoming: boolean;
  placement: CampaignDraft["placement"];
  stores: { id: string; name: string }[];
  brand: MemberBrand;
}
/** 智慧搜尋的結果；eligibility 是平台判定會員現在能不能領取點數 */
export type SmartSearchTask = MemberCampaign & { eligibility: TaskEligibility };
export type SmartSearchResponse = SmartSearchResult<SmartSearchTask, RedemptionItem, MemberBrand>;
/** 已完成的任務：完成時間為實際時間 */
export interface CompletedTask extends MemberCampaign { completedAt: string; pointsEarned: number }
export interface MemberStore { id: string; brandId: string; name: string; address: string; hours: WeeklyHours; openNow: boolean }
