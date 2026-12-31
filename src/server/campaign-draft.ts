import type { CampaignDraft } from "../shared/campaign";
import { isStartPassed } from "../shared/schedule";
import { createCampaign, findCampaign, logCampaignEvent, performAction, reviewStored, withDisplayStatus } from "./campaigns";
import type { Db } from "./db";
import { displayDate } from "./settings";

export const SYSTEM_ACTOR = "系統（自動發布）";
export const AI_ACTOR = "AI";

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
