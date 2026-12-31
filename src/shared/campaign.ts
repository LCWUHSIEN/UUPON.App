import { reviewGiveaway, type Giveaway } from "./giveaway";
import { periodDays, type Schedule } from "./schedule";
import { getTaskTemplate } from "./templates";

/** 官方安排的版位，選填。「為你推薦」由系統挑選，不是版位（ADR 0027）。 */
export const placements = {
  "home-featured": "首頁精選",
  "task-center-top": "列表置頂",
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
  /** 會員開始看得到的日期；null 表示和開始日同一天 */
  publishDate: string | null;
  startDate: string | null;
  endDate: string | null;
  reward: number | null;
  quota: number | null;
  budget: number | null;
  /** null 表示不指定，活動仍列在任務清單 */
  placement: Placement | null;
  /** 贈品說明，選填；null 表示沒有贈品 */
  giveaway: Giveaway | null;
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

/** 活動期間的規則：順序、長度上限與是否已過期。產生草稿前的提示與審核規則共用。 */
export function reviewPeriod(s: Schedule, templateId: string | null, today: string): Violation[] {
  const violations: Violation[] = [];
  const template = getTaskTemplate(templateId);
  if (s.startDate && s.endDate) {
    if (s.startDate > s.endDate) violations.push({ code: "period-order", message: "開始日不能晚於結束日" });
    if (template && periodDays(s.startDate, s.endDate) > template.maxDays) {
      violations.push({ code: "period-too-long", message: `${template.name}活動最長 ${template.maxDays} 天` });
    }
  }
  if (s.publishDate && s.startDate && s.publishDate > s.startDate) {
    violations.push({ code: "publish-after-start", message: "發布日不能晚於開始日" });
  }
  if (s.endDate && s.endDate < today) violations.push({ code: "period-ended", message: "結束日不能早於展示時間" });
  return violations;
}

/** 活動文案的字數上限 */
export const COPY_MAX = 200;
const characters = new Intl.Segmenter("zh-Hant", { granularity: "grapheme" });
/** 使用者看到的字數：前後空白不計，一個表情符號算一個字 */
export const copyLength = (copy: string): number => [...characters.segment(copy.trim())].length;

/** 文案字數的規則，編輯時的提示與審核規則共用 */
export function reviewCopy(copy: string): Violation[] {
  const length = copyLength(copy);
  return length > COPY_MAX ? [{ code: "copy-too-long", message: `活動文案最多 ${COPY_MAX} 字，目前 ${length} 字` }] : [];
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
  ];
  for (const [label, missing] of required) {
    if (missing) add("missing-field", `缺少${label}`);
  }

  violations.push(...reviewCopy(draft.copy), ...reviewGiveaway(draft.giveaway));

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

  const template = getTaskTemplate(draft.templateId);
  if (draft.templateId && !template) add("unknown-template", "不存在的任務模板");
  if (template) {
    for (const message of template.checkFields(draft.templateFields)) add("template-violation", message);
    if (draft.reward !== null && (draft.reward < template.minReward || draft.reward > template.maxReward)) {
      add("template-violation", `${template.name}獎勵須為 ${template.minReward}–${template.maxReward} 點`);
    }
  }

  violations.push(...reviewPeriod(draft, draft.templateId, ctx.today));
  if (template?.checkPeriod && draft.startDate && draft.endDate && draft.startDate <= draft.endDate) {
    for (const message of template.checkPeriod(draft.templateFields, draft.startDate, draft.endDate)) add("template-violation", message);
  }

  if (draft.reward !== null && draft.quota !== null && draft.budget !== null) {
    const cost = draft.reward * draft.quota;
    if (cost > draft.budget) add("over-budget", `獎勵 × 名額共 ${cost} 點，超過預算 ${draft.budget} 點`);
  }
  return violations;
}
