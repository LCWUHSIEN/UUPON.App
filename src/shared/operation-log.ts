/** 操作紀錄的篩選，每組對應一或多個動作代碼 */
export const operationGroups = {
  create: { label: "新增", actions: ["create", "ai-draft"] },
  edit: { label: "修改", actions: ["edit", "upload-image"] },
  publish: { label: "送審與發布", actions: ["submit", "approve-and-publish"] },
  stop: { label: "退回、取消與下架", actions: ["return", "cancel", "take-down"] },
  remove: { label: "移除", actions: ["remove-image"] },
} as const;
export type OperationGroup = keyof typeof operationGroups;
export const operationGroupIds = Object.keys(operationGroups) as [OperationGroup, ...OperationGroup[]];

export const targetKindLabels = {
  campaign: "活動", brand: "品牌", product: "產品或服務", audience: "目標客群", store: "門市", setting: "共用設定",
} as const;
export type TargetKind = keyof typeof targetKindLabels;

export interface Operation {
  id: string;
  /** 實際時間 */
  at: string;
  actor: string;
  action: string;
  targetKind: TargetKind;
  targetId: string;
  targetName: string;
  detail: string;
}

export interface LogPage<T> { total: number; pageSize: number; items: T[] }

/** actors 是紀錄裡出現過的所有操作者，供篩選使用 */
export interface OperationPage extends LogPage<Operation> { actors: string[] }

/** 一個欄位修改前後的內容；內容無法用一句話表達時（例如問卷題目、營業時間）只給名稱 */
export interface FieldChange { label: string; before?: string; after?: string }

const VALUE_MAX = 200;
const quote = (value: string) =>
  value === "" ? "空白" : `「${value.length > VALUE_MAX ? `${value.slice(0, VALUE_MAX)}…` : value}」`;

export function describeChanges(changes: FieldChange[]): string {
  return `修改：${changes.map(({ label, before, after }) =>
    before === undefined || after === undefined ? label : `${label}（${quote(before)}→${quote(after)}）`).join("、")}`;
}
