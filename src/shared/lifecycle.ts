/** 存在資料庫的活動狀態。「已結束」由展示時間推算，不另外存。 */
export type StoredStatus = "draft" | "pending" | "published" | "cancelled" | "taken-down";
export type DisplayStatus = StoredStatus | "published-not-started" | "ended";
export const campaignActions = ["submit", "approve-and-publish", "return", "cancel", "take-down"] as const;
export type CampaignAction = (typeof campaignActions)[number];

export const statusLabels: Record<DisplayStatus, string> = {
  draft: "草稿",
  pending: "待審核",
  published: "已發布",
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
  "take-down": "下架",
};

const transitions: Record<CampaignAction, Partial<Record<StoredStatus, StoredStatus>>> = {
  submit: { draft: "pending" },
  "approve-and-publish": { draft: "published", pending: "published" },
  return: { pending: "draft" },
  cancel: { draft: "cancelled", pending: "cancelled" },
  "take-down": { published: "taken-down" },
};

/** 需要附上原因的動作 */
export const actionsRequiringReason: CampaignAction[] = ["return", "cancel", "take-down"];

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

/** 點鑽人員按得到的動作。送審由系統執行：AI 產生的活動直接交給點鑽人員審核，手動建立的不必送審（ADR 0011）。 */
const operatorActions: CampaignAction[] = ["approve-and-publish", "return", "cancel", "take-down"];

/** 點鑽人員在目前狀態可以執行的動作 */
export function availableActions(status: StoredStatus): CampaignAction[] {
  return operatorActions.filter((a) => applyAction(status, a).ok);
}

interface Timed {
  status: StoredStatus;
  startDate: string | null;
  endDate: string | null;
}

export function displayStatus(c: Timed, today: string): DisplayStatus {
  if (c.status !== "published" || !c.startDate || !c.endDate) return c.status;
  if (today > c.endDate) return "ended";
  if (today < c.startDate) return "published-not-started";
  return "published";
}

export function isVisibleToMembers(c: Timed, today: string): boolean {
  return Boolean(c.startDate && c.endDate && displayStatus(c, today) === "published");
}
