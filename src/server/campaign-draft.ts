import type { CampaignDraft } from "../shared/campaign";
import { isStartPassed } from "../shared/schedule";
import { estimateBudget } from "../shared/campaign-draft";
import { aiDraftProposalSchema } from "../shared/schemas";
import { getTaskTemplate } from "../shared/templates";
import type { z } from "zod";
import type { campaignBriefSchema } from "../shared/schemas";
import type { CampaignDraftProvider } from "./ai/campaign-draft";
import { AiError, failAi, invalidOutput } from "./ai/failure";
import { createCampaign, findCampaign, logCampaignEvent, performAction, reviewStored, withDisplayStatus } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { displayDate } from "./settings";

export const SYSTEM_ACTOR = "系統（自動發布）";
export const AI_ACTOR = "AI";

type Brief = z.infer<typeof campaignBriefSchema>;

async function propose(db: Db, provider: CampaignDraftProvider, input: Parameters<CampaignDraftProvider["generate"]>[0]) {
  try {
    const parsed = aiDraftProposalSchema.safeParse(await provider.generate(input));
    if (!parsed.success) throw invalidOutput(parsed.error);
    const own = new Set(input.stores.map((s) => s.id));
    if (!parsed.data.storeIds.every((id) => own.has(id))) throw new AiError("invalid-output", "storeIds：包含不屬於這個品牌的門市");
    return parsed.data;
  } catch (error) {
    failAi(db, error, {
      source: "campaign-draft", provider: provider.name, reasonFor: "admin",
      message: "AI 暫時無法產生草稿，你填寫的內容已保留，可重試或手動建立活動。",
    });
  }
}

/**
 * AI 產生活動草稿：AI 只提出名稱、文案、門市、獎勵、名額與版位；
 * 品牌、期間、預算與模板以需求為準。審核規則決定可否發布，違規時仍建立並回報供修正。
 * 產生後由 AI 送審，直接進入待審核，由點鑽人員核准並發布或退回（ADR 0011）。
 * 要求自動發布時，必須通過與人工核准相同的審核規則，並在活動紀錄標明為系統自動發布。
 */
export async function generateCampaignDraft(db: Db, brief: Brief & { actor: string }, provider: CampaignDraftProvider) {
  const brand = db.prepare("SELECT id, name FROM brands WHERE id = ?").get(brief.brandId) as { id: string; name: string } | undefined;
  if (!brand) throw new HttpError(422, "找不到品牌");
  const audience = brief.audienceId
    ? db.prepare("SELECT id, name FROM audiences WHERE id = ?").get(brief.audienceId) as { id: string; name: string } | undefined
    : null;
  if (audience === undefined) throw new HttpError(422, "找不到目標客群");
  const template = getTaskTemplate(brief.templateId);
  if (!template) throw new HttpError(422, "找不到任務模板");
  const stores = db.prepare("SELECT id, name FROM stores WHERE brand_id = ? ORDER BY id").all(brand.id) as { id: string; name: string }[];

  const draftFields = template.draftFields({ brandName: brand.name, goal: brief.goal, constraints: brief.constraints });
  const proposal = await propose(db, provider, {
    brief: { goal: brief.goal, constraints: brief.constraints, budget: brief.budget, startDate: brief.startDate, endDate: brief.endDate },
    brand, audience, stores,
    template: {
      id: template.id, name: template.name, suggestedReward: template.suggestedReward,
      requirement: template.requirement(draftFields), draftFields,
    },
  });

  const { campaign, violations, autoPublished } = registerAiDraft(db, {
    draft: {
      ...proposal, storeIds: [...new Set(proposal.storeIds)],
      brandId: brand.id, templateId: template.id, publishDate: brief.publishDate, startDate: brief.startDate, endDate: brief.endDate, budget: brief.budget, giveaway: null,
    },
    actor: brief.actor, provider, autoPublish: brief.autoPublish,
  });
  return {
    campaign, violations, autoPublished,
    estimate: estimateBudget(proposal.reward, proposal.quota, brief.budget),
    ai: { provider: provider.name, simulated: provider.simulated },
  };
}

/** 建立 AI 產生的活動並送審；要求自動發布且通過審核規則時直接核准並發布 */
export function registerAiDraft(db: Db, { draft, actor, provider, autoPublish, note }: {
  draft: CampaignDraft; actor: string; provider: { name: string; simulated: boolean }; autoPublish: boolean;
  /** 附在活動紀錄後面的說明 */
  note?: string;
}) {
  // 建立草稿、留紀錄與自動發布放在同一筆交易：中途出錯時不會留下做一半的活動
  return db.transaction(() => {
    const created = createCampaign(db, actor, draft);
    logCampaignEvent(db, created.id, actor, "ai-draft",
      `AI 產生草稿（${provider.simulated ? "模擬 AI：只驗證操作流程" : `${provider.name}，由 AI 產生，請確認內容`}）${note ? `；${note}` : ""}`);

    // 開始日已過時要由人決定今天開始或整段順延，不自動發布
    const violations = reviewStored(db, created);
    const autoPublished = autoPublish && violations.length === 0 && !isStartPassed(created, displayDate(db));
    performAction(db, created.id, autoPublished ? SYSTEM_ACTOR : AI_ACTOR, "submit");
    if (autoPublished) {
      performAction(db, created.id, SYSTEM_ACTOR, "approve-and-publish", `系統自動發布（點鑽人員 ${actor} 要求）：已通過審核規則，未經人工核准`);
    }
    return { campaign: withDisplayStatus(db, findCampaign(db, created.id)), violations, autoPublished };
  }).immediate();
}
