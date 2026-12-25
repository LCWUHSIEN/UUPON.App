import type { CampaignDraft } from "../../shared/campaign";

export const emptyDraft: CampaignDraft = {
  name: "", brandId: null, storeIds: [], templateId: null, templateFields: {}, copy: "",
  publishDate: null, startDate: null, endDate: null, reward: null, quota: null, budget: null, placement: null,
};

/** 從活動取出草稿欄位（去掉狀態、時間等） */
export const toDraft = (c: CampaignDraft): CampaignDraft =>
  Object.fromEntries(Object.keys(emptyDraft).map((k) => [k, c[k as keyof CampaignDraft]])) as unknown as CampaignDraft;
