import type { Placement } from "../../shared/campaign";

/**
 * 活動草稿的 AI：只負責把行銷需求整理成草稿欄位（AGENTS.md R11、ADR 0006）。
 * 審核規則、預算與發布由 src/shared/ 的規則決定。輸出由呼叫端以 aiDraftProposalSchema 檢查，
 * 格式不符或引用不屬於品牌的門市就視為 AI 失敗。
 */
export interface CampaignDraftProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面與活動紀錄必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應符合 aiDraftProposalSchema */
  generate(input: {
    brief: { goal: string; constraints: string; budget: number; startDate: string; endDate: string };
    brand: { id: string; name: string };
    audience: { id: string; name: string } | null;
    stores: { id: string; name: string }[];
    template: { id: string; name: string; suggestedReward: number; requirement: string; draftFields: Record<string, unknown> };
  }): Promise<unknown>;
}

const numberAfter = (text: string, pattern: RegExp) => {
  const value = text.match(pattern)?.[1];
  return value === undefined ? undefined : Number(value);
};

/** 模擬 AI：以規則從需求與限制文字組出草稿，沒有呼叫真實模型。 */
export const ruleBasedCampaignDraft: CampaignDraftProvider = {
  name: "mock",
  simulated: true,
  async generate({ brief, brand, audience, stores, template }) {
    const reward = numberAfter(brief.constraints, /獎勵\s*(\d+)\s*點/) ?? template.suggestedReward;
    const quota = numberAfter(brief.constraints, /名額\s*(\d+)/) ?? Math.max(1, Math.floor(brief.budget / Math.max(1, reward)));
    const named = stores.filter((s) => brief.constraints.includes(s.name.replace(brand.name, "").trim().replace(/店$/, "")));
    const wanted = `${brief.goal}${brief.constraints}`;
    const placement: Placement | null = /首頁/.test(wanted) ? "home-featured" : /置頂/.test(wanted) ? "task-center-top" : null;
    return {
      name: `${brand.name}${brief.goal.slice(0, 20)}${template.name}`,
      copy: `${brief.goal}。完成${template.name}可獲得 ${reward} 點${audience ? `（適合${audience.name}）` : ""}。`,
      storeIds: (named.length > 0 ? named : stores).map((s) => s.id),
      templateFields: template.draftFields,
      reward,
      quota,
      placement,
    };
  },
};
