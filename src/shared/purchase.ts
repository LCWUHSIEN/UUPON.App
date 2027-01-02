import type { CampaignDraft } from "./campaign";
import { weekdayOf } from "./hours";

export type PosState = "completed" | "voided" | "refunded";

export const purchaseDecisionLabels = {
  "purchase-not-found": "找不到可供此會員驗證的模擬 POS 交易",
  "purchase-not-completed": "這筆模擬 POS 交易已取消或退款",
  "purchase-brand-mismatch": "交易品牌不符",
  "purchase-store-mismatch": "交易門市不適用",
  "purchase-spend-insufficient": "交易金額未達最低消費門檻",
  "purchase-outside-period": "消費日期不在活動期間",
  "purchase-future": "消費時間晚於目前展示時間",
  "purchase-outside-hours": "消費時間不在指定的星期或時段",
  "purchase-already-used": "這筆模擬 POS 交易已用於發點",
} as const;

export type PurchaseRejection = keyof typeof purchaseDecisionLabels;

export interface PurchaseEvidence {
  amountNtd: number;
  brandId: string;
  storeId: string;
  storeBrandId: string;
  occurredAt: string;
  state: PosState;
}

export interface PosTransactionOption {
  id: string;
  storeName: string;
  amountNtd: number;
  occurredAt: string;
  state: PosState;
  used: boolean;
}

export const posStateLabels: Record<PosState, string> = {
  completed: "已完成",
  voided: "已取消",
  refunded: "已退款",
};

export type PurchaseCampaign = Pick<CampaignDraft, "brandId" | "storeIds" | "templateFields" | "startDate" | "endDate">;

export function verifyPurchase(campaign: PurchaseCampaign, transaction: PurchaseEvidence, displayTime: string) {
  if (transaction.state !== "completed") return "purchase-not-completed";
  if (transaction.brandId !== campaign.brandId) return "purchase-brand-mismatch";
  if (transaction.storeBrandId !== campaign.brandId || !campaign.storeIds.includes(transaction.storeId)) {
    return "purchase-store-mismatch";
  }

  const minSpend = campaign.templateFields.minSpend;
  if (typeof minSpend !== "number" || !Number.isSafeInteger(minSpend) || minSpend < 1) return "invalid-task";
  if (transaction.amountNtd < minSpend) return "purchase-spend-insufficient";

  const purchaseDate = transaction.occurredAt.slice(0, 10);
  if (!campaign.startDate || !campaign.endDate || purchaseDate < campaign.startDate || purchaseDate > campaign.endDate) {
    return "purchase-outside-period";
  }
  if (transaction.occurredAt > displayTime) return "purchase-future";
  return "eligible";
}

/** 離峰消費：除了指定消費的條件，消費時間還要落在指定的星期與時段（結束時間當下不算） */
export function verifyOffPeak(campaign: PurchaseCampaign, transaction: PurchaseEvidence, displayTime: string) {
  const decision = verifyPurchase(campaign, transaction, displayTime);
  if (decision !== "eligible") return decision;
  const { days, from, to } = campaign.templateFields;
  const time = transaction.occurredAt.slice(11, 16);
  return Array.isArray(days) && days.includes(weekdayOf(transaction.occurredAt)) && time >= String(from) && time < String(to)
    ? "eligible" : "purchase-outside-hours";
}
