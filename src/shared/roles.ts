import { applyAction, isActionAvailable, type CampaignAction, type DisplayStatus, type StoredStatus } from "./lifecycle";

/** 點鑽管理端的權限。查看活動、品牌與門市、兌換紀錄不需要權限，每種角色都看得到。 */
export type Permission = "campaign-edit" | "campaign-review" | "catalog-edit" | "operations-view" | "issues-view" | "demo-settings";

interface RoleSpec {
  label: string;
  description: string;
  permissions: readonly Permission[];
  /** 各活動狀態可以做的動作 */
  actions: Partial<Record<StoredStatus, readonly CampaignAction[]>>;
}

/** 角色與權限的唯一來源，畫面與 API 都用這裡判斷（ADR 0017、0035） */
export const roles = {
  admin: {
    label: "管理者",
    description: "可以使用所有功能。",
    permissions: ["campaign-edit", "campaign-review", "catalog-edit", "operations-view", "issues-view", "demo-settings"],
    // 管理者自己就能核准，不必先送審
    actions: { draft: ["approve-and-publish", "cancel"], pending: ["approve-and-publish", "return", "cancel"], published: ["unschedule", "take-down"] },
  },
  reviewer: {
    label: "審核者",
    description: "核准並發布、退回、取消待審核的活動，取消排程與下架已發布的活動；可以查閱操作紀錄。不能修改內容。",
    permissions: ["campaign-review", "operations-view"],
    actions: { pending: ["approve-and-publish", "return", "cancel"], published: ["unschedule", "take-down"] },
  },
  editor: {
    label: "編輯",
    description: "建立與修改活動、品牌與門市資料，活動要送審後由審核者發布。",
    permissions: ["campaign-edit", "catalog-edit"],
    actions: { draft: ["submit", "cancel"], pending: ["cancel"] },
  },
  engineer: {
    label: "工程人員",
    description: "查閱系統問題與操作紀錄，設定展示時間。不能修改活動與品牌資料。",
    permissions: ["operations-view", "issues-view", "demo-settings"],
    actions: {},
  },
} as const satisfies Record<string, RoleSpec>;

export type Role = keyof typeof roles;

/** 點鑽管理端的帳號；角色由帳號決定（ADR 0035） */
export interface AdminAccount { id: string; role: Role }

/** 寫進紀錄的操作者：帳號加上當時的角色 */
export const signature = ({ id, role }: AdminAccount) => `${id}（${roles[role].label}）`;
export const roleIds = Object.keys(roles) as [Role, ...Role[]];

export function can(role: Role, permission: Permission): boolean {
  return (roles[role].permissions as readonly Permission[]).includes(permission);
}

/** 這個角色在活動目前狀態看得到的動作；shown 是依展示時間推算的狀態 */
export function availableActions(status: StoredStatus, role: Role, shown: DisplayStatus = status): CampaignAction[] {
  const actions: RoleSpec["actions"] = roles[role].actions;
  return (actions[status] ?? []).filter((a) => applyAction(status, a).ok && isActionAvailable(a, shown));
}

/** 這個角色能不能執行動作。管理者不受限制；活動狀態是否允許另由 applyAction 判斷。 */
export function mayPerform(role: Role, status: StoredStatus, action: CampaignAction, shown: DisplayStatus = status): boolean {
  return role === "admin" || availableActions(status, role, shown).includes(action);
}
