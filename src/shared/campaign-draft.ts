import type { CampaignDraft } from "./campaign";

/** 預算估算：獎勵 × 名額 = 最多會發出的點數，與預算比較。 */
export function estimateBudget(reward: number, quota: number, budget: number) {
  const maxPoints = reward * quota;
  return { maxPoints, budget, remaining: budget - maxPoints, overBudget: maxPoints > budget };
}

export type BudgetEstimate = ReturnType<typeof estimateBudget>;

export const emptyDraft: CampaignDraft = {
  name: "", brandId: null, storeIds: [], templateId: null, templateFields: {}, copy: "",
  publishDate: null, startDate: null, endDate: null, reward: null, quota: null, budget: null, placement: null, giveaway: null,
};

/** 從活動取出草稿欄位（去掉狀態、時間等） */
export const toDraft = (c: CampaignDraft): CampaignDraft =>
  Object.fromEntries(Object.keys(emptyDraft).map((k) => [k, c[k as keyof CampaignDraft]])) as unknown as CampaignDraft;

const COPY_SUFFIX = "（複製）";

/** 複製為新活動：帶入內容，日期多半已經過了，所以要重新填 */
export const copyDraft = (c: CampaignDraft): CampaignDraft => ({
  ...toDraft(c), name: c.name.endsWith(COPY_SUFFIX) ? c.name : `${c.name}${COPY_SUFFIX}`, publishDate: null, startDate: null, endDate: null,
});

type BudgetFields = Pick<CampaignDraft, "reward" | "quota" | "budget">;

/** 改獎勵或名額時，預算跟著「獎勵 × 名額」更新；自己填過不同的預算就不改 */
export function withAutoBudget<T extends BudgetFields>(draft: T, patch: Partial<T>): T {
  const cost = ({ reward, quota }: BudgetFields) => reward === null || quota === null ? null : reward * quota;
  const next = { ...draft, ...patch };
  const follows = !("budget" in patch) && ("reward" in patch || "quota" in patch) && (draft.budget === null || draft.budget === cost(draft));
  return follows ? { ...next, budget: cost(next) } : next;
}

/** 沒有選適用門市時，品牌的所有門市都適用。還沒選品牌或品牌沒有門市時維持空的，由審核規則提醒。 */
export const withDefaultStores = (draft: CampaignDraft, brandStores: Record<string, string[]>): CampaignDraft =>
  draft.storeIds.length > 0 || !draft.brandId ? draft : { ...draft, storeIds: brandStores[draft.brandId] ?? [] };
