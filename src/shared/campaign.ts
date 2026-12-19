import { taskTemplates } from "./templates";

export const placements = {
  "home-featured": "首頁精選",
  "task-center-top": "任務中心置頂",
} as const;
export type Placement = keyof typeof placements;

/** 活動內容。草稿可以先存不完整的內容，審核時才檢查。 */
export interface CampaignDraft {
  name: string;
  brandId: string | null;
  storeIds: string[];
  templateId: string | null;
  templateFields: Record<string, unknown>;
  copy: string;
  startDate: string | null;
  endDate: string | null;
  reward: number | null;
  quota: number | null;
  budget: number | null;
  placement: Placement | null;
}

export interface ReviewContext {
  /** 展示時間的日期（YYYY-MM-DD） */
  today: string;
  /** 品牌 ID → 該品牌的門市 ID */
  brandStores: Record<string, string[]>;
}

export interface Violation {
  code: string;
  message: string;
}

const DAY_MS = 86_400_000;

/** 活動期間的天數，含開始日與結束日 */
export function periodDays(startDate: string, endDate: string): number {
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / DAY_MS) + 1;
}

const blank = (v: string | null) => v === null || v.trim() === "";

/** 審核規則：回傳所有違規；空陣列表示可以核准並發布。 */
export function reviewCampaign(draft: CampaignDraft, ctx: ReviewContext): Violation[] {
  const violations: Violation[] = [];
  const add = (code: string, message: string) => violations.push({ code, message });

  const required: [string, boolean][] = [
    ["活動名稱", blank(draft.name)],
    ["活動文案", blank(draft.copy)],
    ["品牌", blank(draft.brandId)],
    ["任務模板", blank(draft.templateId)],
    ["開始日", blank(draft.startDate)],
    ["結束日", blank(draft.endDate)],
    ["獎勵點數", draft.reward === null],
    ["名額", draft.quota === null],
    ["預算", draft.budget === null],
    ["版位", draft.placement === null],
  ];
  for (const [label, missing] of required) {
    if (missing) add("missing-field", `缺少${label}`);
  }

  for (const [label, value] of [
    ["名額", draft.quota],
    ["預算", draft.budget],
  ] as const) {
    if (value !== null && (!Number.isInteger(value) || value < 1)) {
      add("invalid-number", `${label}必須是正整數`);
    }
  }

  if (draft.storeIds.length === 0) {
    add("no-store", "至少要選一間適用門市");
  } else if (draft.brandId) {
    const own = ctx.brandStores[draft.brandId] ?? [];
    if (draft.storeIds.some((id) => !own.includes(id))) {
      add("store-not-in-brand", "適用門市必須屬於活動品牌");
    }
  }

  const template = draft.templateId ? taskTemplates[draft.templateId] : undefined;
  if (draft.templateId && !template) add("unknown-template", "不存在的任務模板");
  if (template) {
    for (const message of template.checkFields(draft.templateFields)) add("template-violation", message);
    if (draft.reward !== null && (draft.reward < template.minReward || draft.reward > template.maxReward)) {
      add("template-violation", `${template.name}獎勵須為 ${template.minReward}–${template.maxReward} 點`);
    }
  }

  if (draft.startDate && draft.endDate) {
    if (draft.startDate >= draft.endDate) add("period-order", "開始日必須早於結束日");
    if (template && periodDays(draft.startDate, draft.endDate) > template.maxDays) {
      add("period-too-long", `${template.name}活動最長 ${template.maxDays} 天`);
    }
  }
  if (draft.endDate && draft.endDate < ctx.today) add("period-ended", "結束日不能早於展示時間");

  if (draft.reward !== null && draft.quota !== null && draft.budget !== null) {
    const cost = draft.reward * draft.quota;
    if (cost > draft.budget) add("over-budget", `獎勵 × 名額共 ${cost} 點，超過預算 ${draft.budget} 點`);
  }
  return violations;
}
