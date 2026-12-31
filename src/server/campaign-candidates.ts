import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { CampaignDraft } from "../shared/campaign";
import {
  CANDIDATE_COUNT, candidateSources, copyStyleProblem, keywordsPromiseGiveaway, reviewCandidates, type CandidateContext, type CandidateText,
} from "../shared/campaign-candidates";
import { estimateBudget } from "../shared/campaign-draft";
import { sourceFieldLabels } from "../shared/campaign-sources";
import { reviewGiveaway } from "../shared/giveaway";
import { aiCandidatesSchema, type aiCandidateSchema, type campaignBriefSchema } from "../shared/schemas";
import { getTaskTemplate } from "../shared/templates";
import type { CampaignCandidatesProvider, CandidatesInput } from "./ai/campaign-candidates";
import { AiError, failAi, invalidOutput } from "./ai/failure";
import { registerAiDraft } from "./campaign-draft";
import { saveCampaignSource } from "./campaign-sources";
import { reviewStored } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";

type Brief = z.infer<typeof campaignBriefSchema>;
type AiCandidate = z.infer<typeof aiCandidateSchema>;

/** 檢查需求並讀出品牌、客群、門市與任務模板；不合格就說明原因，不呼叫 AI */
function loadBrief(db: Db, brief: Brief) {
  const brand = db.prepare("SELECT id, name, voice FROM brands WHERE id = ?").get(brief.brandId) as { id: string; name: string; voice: string } | undefined;
  if (!brand) throw new HttpError(422, "找不到品牌");
  const audience = brief.audienceId
    ? db.prepare("SELECT id, name FROM audiences WHERE id = ?").get(brief.audienceId) as { id: string; name: string } | undefined
    : null;
  if (audience === undefined) throw new HttpError(422, "找不到目標客群");
  const template = getTaskTemplate(brief.templateId);
  if (!template) throw new HttpError(422, "找不到任務模板");
  const style = copyStyleProblem(brief.copyStyle, brand.voice);
  if (style) throw new HttpError(422, style);
  const [incomplete] = reviewGiveaway(brief.giveaway);
  if (incomplete) throw new HttpError(422, incomplete.message);
  if (!brief.giveaway && keywordsPromiseGiveaway(brief.keywords)) {
    throw new HttpError(422, "關鍵字提到贈品，但沒有填贈品資訊。請填寫贈品資訊，或修改關鍵字。");
  }
  const stores = db.prepare("SELECT id, name FROM stores WHERE brand_id = ? ORDER BY id").all(brand.id) as { id: string; name: string }[];
  const templateFields = template.draftFields({ brandName: brand.name, goal: brief.keywords, constraints: brief.constraints });
  const requirement = template.requirement(templateFields);
  const context: CandidateContext = {
    copyLimit: brief.copyLimit, giveaway: brief.giveaway, reward: brief.reward, brandVoice: brand.voice, keywords: brief.keywords,
    knownText: `${brand.name} ${template.name} ${requirement}`,
  };
  return { brief, brand, audience, template, stores, templateFields, requirement, context };
}
type LoadedBrief = ReturnType<typeof loadBrief>;

const ownsStores = ({ stores }: LoadedBrief, candidates: AiCandidate[]) => {
  const own = new Set(stores.map((s) => s.id));
  return candidates.every((c) => c.storeIds.every((id) => own.has(id)));
};

/** 請 AI 提案；內容不合格時說明原因並請它修正一次，仍不合格就是 AI 失敗 */
async function propose(db: Db, loaded: LoadedBrief, provider: CampaignCandidatesProvider, count: number, kept: CandidateText[], replaced: CandidateText | null) {
  const { brief, brand, audience, template, stores, requirement, context } = loaded;
  const input: CandidatesInput = {
    count, brand, audience, stores, kept, replaced,
    brief: {
      keywords: brief.keywords, constraints: brief.constraints, budget: brief.budget, startDate: brief.startDate, endDate: brief.endDate,
      reward: brief.reward, giveaway: brief.giveaway, copyLimit: brief.copyLimit, copyStyle: brief.copyStyle,
    },
    template: { id: template.id, name: template.name, suggestedReward: template.suggestedReward, requirement },
  };
  const ask = async (request: CandidatesInput) => {
    const parsed = aiCandidatesSchema.safeParse(await provider.generate(request));
    if (!parsed.success) throw invalidOutput(parsed.error);
    const { candidates } = parsed.data;
    if (candidates.length !== count) throw new AiError("invalid-output", `candidates：需要 ${count} 個，收到 ${candidates.length} 個`);
    if (!ownsStores(loaded, candidates)) throw new AiError("invalid-output", "storeIds：包含不屬於這個品牌的門市");
    // 風格填了就照填的，AI 只負責依它寫文案
    return candidates.map((c) => ({ ...c, copyStyle: brief.copyStyle ?? c.copyStyle }));
  };
  const others = [...kept, ...(replaced ? [replaced] : [])];
  try {
    const first = await ask(input);
    const problems = reviewCandidates(first, context, others);
    if (problems.length === 0) return first;
    const second = await ask({
      ...input, problem: problems.map((p) => p.message).join("；"), previous: first.map(({ angle, name, copy }) => ({ angle, name, copy })),
    });
    const remaining = reviewCandidates(second, context, others);
    // 只記檢查項目，不記文案內容
    if (remaining.length > 0) throw new AiError("invalid-output", `修正一次後仍不合格：${remaining.map((p) => p.code).join("、")}`);
    return second;
  } catch (error) {
    failAi(db, error, {
      source: "campaign-draft", provider: provider.name, reasonFor: "admin",
      message: "AI 暫時無法產生方案，你填寫的內容與已產生的方案都已保留，可重試或手動建立活動。",
    });
  }
}

const toCampaignDraft = ({ brief, brand, template, templateFields }: LoadedBrief, c: AiCandidate): CampaignDraft => ({
  name: c.name, copy: c.copy, storeIds: [...new Set(c.storeIds)], reward: c.reward, quota: c.quota, placement: c.placement,
  brandId: brand.id, templateId: template.id, templateFields,
  publishDate: brief.publishDate, startDate: brief.startDate, endDate: brief.endDate, budget: brief.budget, giveaway: brief.giveaway,
});

const sourcesOf = ({ brief, template }: LoadedBrief, c: AiCandidate) => candidateSources(brief, c, template.fields.length > 0);

/** 加上畫面比較方案需要的資訊 */
function present(db: Db, loaded: LoadedBrief, candidate: AiCandidate) {
  const draft = toCampaignDraft(loaded, candidate);
  return {
    ...candidate, storeIds: draft.storeIds,
    storeNames: loaded.stores.filter((s) => draft.storeIds.includes(s.id)).map((s) => s.name),
    requirement: loaded.requirement,
    violations: reviewStored(db, draft),
    estimate: estimateBudget(candidate.reward, candidate.quota, loaded.brief.budget),
    sources: sourcesOf(loaded, candidate),
  };
}

const aiInfo = ({ name, simulated }: CampaignCandidatesProvider) => ({ provider: name, simulated });

/** 一次產生 3 個方案；只回傳給畫面暫存，不寫入資料庫 */
export async function generateCandidates(db: Db, brief: Brief, provider: CampaignCandidatesProvider) {
  const loaded = loadBrief(db, brief);
  const candidates = await propose(db, loaded, provider, CANDIDATE_COUNT, [], null);
  return { candidates: candidates.map((c) => present(db, loaded, c)), ai: aiInfo(provider) };
}

/** 只換掉其中一個方案 */
export async function replaceCandidate(db: Db, brief: Brief, kept: CandidateText[], replaced: CandidateText, provider: CampaignCandidatesProvider) {
  const loaded = loadBrief(db, brief);
  const [candidate] = await propose(db, loaded, provider, 1, kept, replaced);
  return { candidate: present(db, loaded, candidate), ai: aiInfo(provider) };
}

/** 把選中的方案建立成活動並送審。方案曾暫存在瀏覽器，所以重新檢查；整批在同一筆交易，成功或都不成立。 */
export function createFromCandidates(db: Db, brief: Brief, candidates: AiCandidate[], actor: string, provider: CampaignCandidatesProvider) {
  const loaded = loadBrief(db, brief);
  if (!ownsStores(loaded, candidates)) throw new HttpError(422, "方案包含不屬於這個品牌的門市，請重新產生");
  const problems = reviewCandidates(candidates, loaded.context);
  if (problems.length > 0) throw new HttpError(422, "方案和填寫的需求不一致，沒有建立任何活動。請重新產生。", problems);
  const planId = randomUUID();
  const items = db.transaction(() => candidates.map((candidate) => {
    const sources = sourcesOf(loaded, candidate);
    // 要付出多少點數沒有人確認過，就不自動發布
    const toConfirm = sources.reward?.origin === "ai" ? [sourceFieldLabels.reward] : [];
    const result = registerAiDraft(db, {
      draft: toCampaignDraft(loaded, candidate), actor, provider, autoPublish: brief.autoPublish && toConfirm.length === 0,
      note: `關鍵字：${brief.keywords}；切入角度：${candidate.angle}`,
    });
    saveCampaignSource(db, result.campaign.id, { planId, files: [], fields: sources });
    return { ...result, toConfirm };
  })).immediate();
  return { planId, items, ai: aiInfo(provider) };
}
