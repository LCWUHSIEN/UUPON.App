import { effectivePublishDate, type Schedule } from "./schedule";

/** 存在資料庫的活動狀態。「已結束」由展示時間推算，不另外存。 */
export type StoredStatus = "draft" | "pending" | "published" | "cancelled" | "taken-down";
export type DisplayStatus = StoredStatus | "scheduled" | "published-not-started" | "ended";
export const campaignActions = ["submit", "approve-and-publish", "return", "cancel", "unschedule", "take-down"] as const;
export type CampaignAction = (typeof campaignActions)[number];

export const statusLabels: Record<DisplayStatus, string> = {
  draft: "草稿",
  pending: "待審核",
  published: "已發布",
  scheduled: "已排程",
  "published-not-started": "已發布（未開始）",
  ended: "已結束",
  cancelled: "已取消",
  "taken-down": "已下架",
};

export const actionLabels: Record<CampaignAction, string> = {
  submit: "送審",
  "approve-and-publish": "核准並發布",
  return: "退回",
  cancel: "取消",
  unschedule: "取消排程",
  "take-down": "下架",
};

const transitions: Record<CampaignAction, Partial<Record<StoredStatus, StoredStatus>>> = {
  submit: { draft: "pending" },
  "approve-and-publish": { draft: "published", pending: "published" },
  return: { pending: "draft" },
  cancel: { draft: "cancelled", pending: "cancelled" },
  unschedule: { published: "draft" },
  "take-down": { published: "taken-down" },
};

/** 需要附上原因的動作 */
export const actionsRequiringReason: CampaignAction[] = ["return", "cancel", "unschedule", "take-down"];

/** 下架前要讓點鑽人員知道的影響 */
export const takeDownEffects = [
  "會員立刻看不到這個活動，還沒完成的人不能再參加。",
  "已經完成的會員保留點數，不會收回。",
  "下架後不能恢復；要再辦，請複製為新活動。",
];

export type ActionResult = { ok: true; status: StoredStatus } | { ok: false; message: string };

export function applyAction(from: StoredStatus, action: CampaignAction): ActionResult {
  const to = transitions[action][from];
  if (!to) return { ok: false, message: `${statusLabels[from]}的活動不能${actionLabels[action]}` };
  return { ok: true, status: to };
}

/** 活動曾經發布過（發布中、已結束或已下架）。之後才會有參與、驗證與發點紀錄。 */
export function hasBeenPublished(status: StoredStatus): boolean {
  return status === "published" || status === "taken-down";
}

export function canEdit(status: StoredStatus): boolean {
  return status === "draft" || status === "pending";
}

interface Timed extends Schedule {
  status: StoredStatus;
}

export function displayStatus(c: Timed, today: string): DisplayStatus {
  if (c.status !== "published" || !c.startDate || !c.endDate) return c.status;
  if (today > c.endDate) return "ended";
  if (today < effectivePublishDate(c)!) return "scheduled";
  if (today < c.startDate) return "published-not-started";
  return "published";
}

/** 會員看得到：從發布日到結束日，包含還沒開始的預告 */
export function isVisibleToMembers(c: Timed, today: string): boolean {
  const shown = displayStatus(c, today);
  return Boolean(c.startDate && c.endDate) && (shown === "published" || shown === "published-not-started");
}

/** 會員看得到，但開始日還沒到，不能參加 */
export const isUpcoming = (c: Timed, today: string): boolean =>
  isVisibleToMembers(c, today) && displayStatus(c, today) === "published-not-started";

/** 目前能不能執行動作。取消排程只限會員還看不到的活動，看得到之後只能下架。 */
export function isActionAvailable(action: CampaignAction, shown: DisplayStatus): boolean {
  return action !== "unschedule" || shown === "scheduled";
}
