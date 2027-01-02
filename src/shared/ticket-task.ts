import type { CampaignDraft } from "./campaign";

export const ticketDecisionLabels = {
  "ticket-not-found": "找不到可供此會員驗證的票券紀錄",
  "ticket-brand-mismatch": "票券品牌不符",
  "ticket-store-mismatch": "核銷門市不適用",
  "ticket-outside-period": "票券紀錄的日期不在活動期間",
  "ticket-future": "票券紀錄的時間晚於目前展示時間",
  "ticket-already-used": "這筆票券紀錄已用於發點",
} as const;
export type TicketRejection = keyof typeof ticketDecisionLabels;

export interface TicketEvidence {
  brandId: string;
  storeId: string;
  /** 核銷當下的展示時間 */
  occurredAt: string;
}

/** 會員可以選擇的核銷紀錄 */
export interface TicketRecordOption {
  id: string;
  title: string;
  /** 核銷門市 */
  detail: string;
  occurredAt: string;
  used: boolean;
}

type TicketCampaign = Pick<CampaignDraft, "brandId" | "storeIds" | "startDate" | "endDate">;

export function verifyTicket(campaign: TicketCampaign, evidence: TicketEvidence, displayTime: string): TicketRejection | "eligible" {
  if (evidence.brandId !== campaign.brandId) return "ticket-brand-mismatch";
  if (!campaign.storeIds.includes(evidence.storeId)) return "ticket-store-mismatch";
  const date = evidence.occurredAt.slice(0, 10);
  if (!campaign.startDate || !campaign.endDate || date < campaign.startDate || date > campaign.endDate) return "ticket-outside-period";
  if (evidence.occurredAt > displayTime) return "ticket-future";
  return "eligible";
}
