import type { z } from "zod";
import type { CampaignDraft } from "./campaign";
import { addDays, periodDays } from "./schedule";
import type { aiPlannedCampaignSchema } from "./schemas";
import { getTaskTemplate, type TaskTemplate } from "./templates";

/* 從文件產生活動（ADR 0028）：AI 讀出內容並附上依據，這裡的規則核對依據、補齊欄位、安排日期，並決定能不能自動發布。 */

/** 會標明來源的欄位 */
export const planFieldLabels = {
  brandId: "品牌", storeIds: "適用門市", templateId: "任務模板", templateFields: "任務內容",
  publishDate: "發布日", startDate: "開始日", endDate: "結束日", reward: "獎勵點數", quota: "名額", budget: "預算",
} as const;
export type PlanField = keyof typeof planFieldLabels;
export const planFieldIds = Object.keys(planFieldLabels) as [PlanField, ...PlanField[]];

/** 活動頁列出來源的所有欄位；後三個只有用關鍵字產生的方案才有（ADR 0037） */
export const sourceFieldLabels = { ...planFieldLabels, copyStyle: "文案風格", placement: "版位", giveaway: "贈品資訊" } as const;
export type SourceField = keyof typeof sourceFieldLabels;
export const sourceFieldIds = Object.keys(sourceFieldLabels) as SourceField[];

/** 欄位來源：表單填寫、文件或補充說明寫明、AI 建議，或找不到 */
export const originLabels = { form: "表單填寫", document: "文件寫明", note: "補充說明", ai: "AI 建議", missing: "沒有提到" } as const;
export type Origin = keyof typeof originLabels;
export interface FieldSource {
  origin: Origin;
  /** 文件或補充說明的原文 */
  quote: string | null;
  /** AI 或規則這樣安排的理由 */
  reason: string | null;
}
export type FieldSources = Partial<Record<SourceField, FieldSource>>;

export type AiPlannedCampaign = z.infer<typeof aiPlannedCampaignSchema>;

/** 同品牌已經排定的活動，安排日期時避開 */
export interface BusyPeriod { brandId: string; name: string; startDate: string; endDate: string }

export interface PlanContext {
  /** 展示時間的日期 */
  today: string;
  note: string;
  /** 所有文字檔的內容 */
  documentText: string;
  /** 有圖片或 PDF：規則讀不到內容，無法逐字比對引用 */
  unreadable: boolean;
  brands: { id: string; name: string; storeIds: string[] }[];
  busy: BusyPeriod[];
}

const EVIDENCE_MAX = 200;
/** 沒寫日期時，最快幾天後開始：留時間給人審核 */
export const PLAN_LEAD_DAYS = 3;
export const PLAN_DEFAULT_DAYS = 14;
/** 往後找幾天的空檔 */
const PLAN_SEARCH_DAYS = 30;

/** 全形轉半形，並去掉千分位 */
const normalize = (text: string) => text.normalize("NFKC").replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
const compact = (text: string) => normalize(text).replace(/\s+/g, "");
const numbersIn = (text: string) => (normalize(text).match(/\d+/g) ?? []).map(Number);

/** 引用的原文是否真的寫著這個值。看不出來時回傳 false，交給人確認。 */
export function quoteStates(field: PlanField, value: unknown, quote: string, today: string): boolean {
  const numbers = numbersIn(quote);
  if (typeof value === "number") return numbers.includes(value);
  if (typeof value !== "string" || !/Date$/.test(field)) return true;
  const [year, month, day] = value.split("-").map(Number);
  if (!numbers.includes(month) || !numbers.includes(day)) return false;
  // 西元年，或寫了「民國」的年份；都沒寫時只接受一年內的日期
  const roc = normalize(quote).match(/民國\s*(\d{2,3})/g)?.map((m) => Number(m.match(/\d+/)![0]) + 1911) ?? [];
  const years = [...numbers.filter((n) => n >= 2000 && n <= 2999), ...roc];
  return years.length > 0 ? years.includes(year) : value < addDays(today, 365) && value > addDays(today, -365);
}

const chineseDigits: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** 原文寫的天數，例如「為期兩週」「14 天」；沒有寫就是 null */
function statedDays(quote: string): number | null {
  const match = normalize(quote).match(/(\d+|[一二兩三四五六七八九十])\s*(?:個)?(天|日|週|周|星期|禮拜)/);
  if (!match || (match[2] === "日" && !/[為共連]/.test(quote))) return null;
  return (chineseDigits[match[1]] ?? Number(match[1])) * (/天|日/.test(match[2]) ? 1 : 7);
}

/** 沒有寫日期時安排一段期間：最快三天後開始，往後找和同品牌活動不重疊的空檔 */
export function suggestPeriod(today: string, days: number, busy: BusyPeriod[]): { startDate: string; endDate: string; clash: string | null } {
  const earliest = addDays(today, PLAN_LEAD_DAYS);
  const overlapping = (start: string) => busy.find((b) => b.startDate <= addDays(start, days - 1) && b.endDate >= start);
  let startDate = earliest;
  let clash = overlapping(startDate);
  while (clash && addDays(clash.endDate, 1) <= addDays(earliest, PLAN_SEARCH_DAYS)) {
    startDate = addDays(clash.endDate, 1);
    clash = overlapping(startDate);
  }
  if (clash) {
    startDate = earliest;
    clash = overlapping(startDate) ?? clash;
  }
  return { startDate, endDate: addDays(startDate, days - 1), clash: clash?.name ?? null };
}

/** AI 以文字列出模板專屬欄位，依欄位種類轉換；看不懂的用模板預設值 */
function readTemplateFields(template: TaskTemplate, entries: AiPlannedCampaign["templateFields"], context: { brandName: string; goal: string }) {
  const fields = template.draftFields({ ...context, constraints: "" });
  const given = new Map(entries.map((e) => [e.key, e.values.map((v) => v.trim()).filter(Boolean)]));
  // AI 寫了題目時不再混入預設題目
  const isLines = (kind: TaskTemplate["fields"][number]["kind"]) => kind === "lines" || kind === "choices";
  const hasLines = template.fields.some((f) => isLines(f.kind) && given.get(f.key)?.length);
  for (const { key, kind } of template.fields) {
    const values = given.get(key) ?? [];
    if (isLines(kind)) {
      if (hasLines) fields[key] = values;
    } else if (kind === "weekdays") {
      const days = [...new Set(values.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      if (days.length > 0) fields[key] = days;
    } else if (kind === "number") {
      const number = Number(normalize(values[0] ?? ""));
      if (values.length > 0 && Number.isInteger(number) && number > 0) fields[key] = number;
    } else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(values[0] ?? "")) fields[key] = values[0];
  }
  return fields;
}

const aiSource = (reason: string): FieldSource => ({ origin: "ai", quote: null, reason });
const missing: FieldSource = { origin: "missing", quote: null, reason: null };

/** 核對 AI 附的依據，補齊能由規則決定的欄位 */
export function completeProposal(ai: AiPlannedCampaign, ctx: PlanContext): { draft: CampaignDraft; sources: FieldSources } {
  const brand = ctx.brands.find((b) => b.id === ai.brandId);
  const template = getTaskTemplate(ai.templateId);
  const draft: CampaignDraft = {
    name: ai.name, copy: ai.copy, brandId: brand?.id ?? null, placement: ai.placement, giveaway: null,
    storeIds: brand ? [...new Set(ai.storeIds)].filter((id) => brand.storeIds.includes(id)) : [],
    templateId: template?.id ?? null,
    templateFields: template ? readTemplateFields(template, ai.templateFields, { brandName: brand?.name ?? "", goal: ai.name }) : {},
    publishDate: ai.publishDate, startDate: ai.startDate, endDate: ai.endDate, reward: ai.reward, quota: ai.quota, budget: ai.budget,
  };

  const verified = (field: PlanField): FieldSource => {
    const e = ai.evidence.find((x) => x.field === field);
    if (!e) return aiSource("AI 沒有說明依據");
    const quote = e.quote?.trim().slice(0, EVIDENCE_MAX) || null;
    const reason = e.reason?.trim().slice(0, EVIDENCE_MAX) || null;
    if (e.origin === "ai") return { origin: "ai", quote, reason };
    const searchable = e.origin === "note" ? ctx.note : ctx.documentText;
    const found = quote !== null && ((e.origin === "document" && ctx.unreadable) || compact(searchable).includes(compact(quote)));
    // 結束日可以寫成天數，例如「為期兩週」
    const stated = found && (quoteStates(field, draft[field], quote, ctx.today)
      || (field === "endDate" && draft.startDate !== null && draft.endDate !== null && statedDays(quote) === periodDays(draft.startDate, draft.endDate)));
    if (stated) return { origin: e.origin, quote, reason };
    return { origin: "ai", quote, reason: found ? "原文沒有寫出確切的值，請確認" : "找不到引用的原文，請確認" };
  };
  const sources: FieldSources = {};
  for (const field of planFieldIds) {
    const value = draft[field];
    const empty = value === null || (Array.isArray(value) && value.length === 0) || (field === "templateFields" && !template);
    // 沒有填發布日就是開始日當天；有些模板沒有專屬欄位。都不算缺漏
    if ((empty && field === "publishDate") || (field === "templateFields" && template?.fields.length === 0)) continue;
    sources[field] = empty ? missing : verified(field);
  }

  // 預算是要付出的點數，沒有人寫就不猜（引用對不上的仍保留數字，請人確認）
  if (sources.budget?.origin === "ai" && !sources.budget.quote) {
    draft.budget = null;
    sources.budget = missing;
  }
  if (draft.reward === null && template) {
    draft.reward = template.suggestedReward;
    sources.reward = aiSource(`沒有提到獎勵，使用${template.name}的建議點數`);
  }
  // 名額只能來自明寫的數字，或由預算計算，才不會超出預算
  if (draft.quota === null || (sources.quota?.origin === "ai" && !sources.quota.quote)) {
    draft.quota = draft.budget !== null && draft.reward ? Math.floor(draft.budget / draft.reward) || null : null;
    sources.quota = draft.quota === null ? missing : aiSource("預算 ÷ 獎勵點數");
  }

  const days = Math.min(PLAN_DEFAULT_DAYS, template?.maxDays ?? PLAN_DEFAULT_DAYS);
  if (draft.startDate !== null && sources.startDate?.origin === "ai" && draft.startDate < ctx.today) draft.startDate = null;
  if (draft.startDate === null && draft.endDate === null) {
    const { startDate, endDate, clash } = suggestPeriod(ctx.today, days, ctx.busy.filter((b) => b.brandId === draft.brandId));
    Object.assign(draft, { startDate, endDate });
    sources.startDate = aiSource(clash
      ? `沒有寫日期；近期沒有空檔，會和「${clash}」重疊`
      : `沒有寫日期，安排在最快 ${PLAN_LEAD_DAYS} 天後、和同品牌活動不重疊的時間`);
    sources.endDate = aiSource(`沒有寫日期，預設 ${days} 天`);
  } else if (draft.startDate !== null && draft.endDate === null) {
    draft.endDate = addDays(draft.startDate, days - 1);
    sources.endDate = aiSource(`沒有寫結束日，預設 ${days} 天`);
  } else if (draft.startDate === null) {
    sources.startDate = missing;
  }
  return { draft, sources };
}

/** 影響何時開始、花多少點數的欄位：不是文件或補充說明寫明的，就要由人確認，不自動發布。回傳欄位名稱。 */
export function fieldsToReview(draft: CampaignDraft, sources: FieldSources): string[] {
  const keys: PlanField[] = [...(draft.publishDate === null ? [] : ["publishDate" as const]), "startDate", "endDate", "reward", "budget"];
  return keys.filter((k) => !["document", "note"].includes(sources[k]?.origin ?? "missing")).map((k) => planFieldLabels[k]);
}
