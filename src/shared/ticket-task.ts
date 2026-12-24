import type { CampaignDraft } from "./campaign";

/** 票券類任務的完成證據：在門市核銷票券，或好友領取了贈送的票券 */
export type TicketActivity = "use" | "gift";

export const ticketDecisionLabels = {
  "ticket-not-found": "找不到可供此會員驗證的票券紀錄",
  "ticket-brand-mismatch": "票券品牌不符",
  "ticket-store-mismatch": "核銷門市不適用",
  "ticket-outside-period": "票券紀錄的日期不在活動期間",
  "ticket-future": "票券紀錄的時間晚於目前展示時間",
  "ticket-already-used": "這筆票券紀錄已用於發點",
  "gift-friend-repeated": "同一位好友在同一個品牌只能計算一次",
} as const;
export type TicketRejection = keyof typeof ticketDecisionLabels;

export interface TicketEvidence {
  brandId: string;
  /** 核銷門市；贈送沒有門市 */
  storeId: string | null;
  /** 核銷或領取當下的展示時間 */
  occurredAt: string;
  /** 這位好友在同一個品牌已經讓贈送者領過點數 */
  friendRepeated: boolean;
}

/** 會員可以選擇的票券紀錄 */
export interface TicketRecordOption {
  id: string;
  title: string;
  /** 核銷門市，或領取的好友 */
  detail: string;
  occurredAt: string;
  used: boolean;
}

type TicketCampaign = Pick<CampaignDraft, "brandId" | "storeIds" | "startDate" | "endDate">;

export function verifyTicket(campaign: TicketCampaign, evidence: TicketEvidence, displayTime: string): TicketRejection | "eligible" {
  if (evidence.brandId !== campaign.brandId) return "ticket-brand-mismatch";
  if (evidence.storeId !== null && !campaign.storeIds.includes(evidence.storeId)) return "ticket-store-mismatch";
  const date = evidence.occurredAt.slice(0, 10);
  if (!campaign.startDate || !campaign.endDate || date < campaign.startDate || date > campaign.endDate) return "ticket-outside-period";
  if (evidence.occurredAt > displayTime) return "ticket-future";
  return evidence.friendRepeated ? "gift-friend-repeated" : "eligible";
}
