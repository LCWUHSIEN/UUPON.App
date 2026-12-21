import { estimateBudget } from "../shared/campaign-draft";
import { canRequestAutoPublish } from "../shared/lifecycle";
import { aiDraftProposalSchema } from "../shared/schemas";
import { getTaskTemplate } from "../shared/templates";
import type { z } from "zod";
import type { campaignBriefSchema } from "../shared/schemas";
import type { CampaignDraftProvider } from "./ai/campaign-draft";
import { createCampaign, findCampaign, logCampaignEvent, performAction, reviewStored, withDisplayStatus } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { getAiFailure } from "./settings";

export const SYSTEM_ACTOR = "系統（自動發布）";

type Brief = z.infer<typeof campaignBriefSchema>;

function aiUnavailable(): never {
  const message = "AI 暫時無法產生草稿，你填寫的內容已保留，可重試或手動建立活動。";
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}

/**
 * AI 產生活動草稿：AI 只提出名稱、文案、門市、獎勵、名額與版位；
 * 品牌、期間、預算與模板以需求為準。審核規則決定可否發布，違規時仍建立草稿並回報供修正。
 * 要求自動發布時，必須通過與人工核准相同的審核規則，並在活動紀錄標明為系統自動發布。
 */
export async function generateCampaignDraft(db: Db, brief: Brief, provider: CampaignDraftProvider) {
  if (brief.autoPublish && !canRequestAutoPublish(brief.role)) {
    throw new HttpError(403, "只有審核者可以要求自動發布");
  }
  const brand = db.prepare("SELECT id, name FROM brands WHERE id = ?").get(brief.brandId) as { id: string; name: string } | undefined;
  if (!brand) throw new HttpError(422, "找不到品牌");
  const audience = brief.audienceId
    ? db.prepare("SELECT id, name FROM audiences WHERE id = ?").get(brief.audienceId) as { id: string; name: string } | undefined
    : null;
  if (audience === undefined) throw new HttpError(422, "找不到目標客群");
  const template = getTaskTemplate(brief.templateId);
  if (!template) throw new HttpError(422, "找不到任務模板");
  const stores = db.prepare("SELECT id, name FROM stores WHERE brand_id = ? ORDER BY id").all(brand.id) as { id: string; name: string }[];

  if (getAiFailure(db)) aiUnavailable();
  let output: unknown;
  try {
    output = await provider.generate({
      brief: { goal: brief.goal, constraints: brief.constraints, budget: brief.budget, startDate: brief.startDate, endDate: brief.endDate },
      brand, audience, stores,
      template: {
        id: template.id, name: template.name, suggestedReward: template.suggestedReward,
        draftFields: template.draftFields({ brandName: brand.name, goal: brief.goal, constraints: brief.constraints }),
      },
    });
  } catch {
    aiUnavailable();
  }
  const parsed = aiDraftProposalSchema.safeParse(output);
  const own = new Set(stores.map((s) => s.id));
  if (!parsed.success || !parsed.data.storeIds.every((id) => own.has(id))) aiUnavailable();
  const proposal = parsed.data;

  // 建立草稿、留紀錄與自動發布放在同一筆交易：中途出錯時不會留下做一半的活動
  const { campaign, violations, autoPublished } = db.transaction(() => {
    const created = createCampaign(db, brief.actor, {
      ...proposal, storeIds: [...new Set(proposal.storeIds)],
      brandId: brand.id, templateId: template.id, startDate: brief.startDate, endDate: brief.endDate, budget: brief.budget,
    });
    logCampaignEvent(db, created.id, brief.actor, "ai-draft",
      `AI 產生草稿（${provider.simulated ? "模擬 AI：只驗證操作流程" : `${provider.name}，由 AI 產生，請確認內容`}）`);

    const violations = reviewStored(db, created);
    const autoPublished = brief.autoPublish && violations.length === 0;
    if (autoPublished) {
      performAction(db, created.id, SYSTEM_ACTOR, "submit");
      performAction(db, created.id, SYSTEM_ACTOR, "approve-and-publish", `系統自動發布（審核者${brief.actor}要求）：已通過審核規則，未經人工核准`);
    }
    return { campaign: withDisplayStatus(db, findCampaign(db, created.id)), violations, autoPublished };
  }).immediate();
  return {
    campaign, violations, autoPublished,
    estimate: estimateBudget(proposal.reward, proposal.quota, brief.budget),
    ai: { provider: provider.name, simulated: provider.simulated },
  };
}
