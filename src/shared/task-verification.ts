import type { CampaignDraft } from "./campaign";
import type { Giveaway } from "./giveaway";
import { isUpcoming, isVisibleToMembers, type StoredStatus } from "./lifecycle";
import type { PointGrantRecord, PointTransaction } from "./points";
import { purchaseDecisionLabels, type PosTransactionOption, type PurchaseRejection } from "./purchase";
import type { Schedule } from "./schedule";
import { ticketDecisionLabels, type TicketRecordOption, type TicketRejection } from "./ticket-task";
import { getTaskTemplate, SURVEY_TEXT_MAX, type SurveyQuestion } from "./templates";

type GrantCampaign = Schedule & Pick<CampaignDraft, "templateId" | "templateFields" | "reward" | "quota" | "budget"> & {
  status: StoredStatus;
};

export interface GrantUsage {
  claimed: boolean;
  issuedCount: number;
  issuedPoints: number;
  /** 會員是不是這個任務的對象；只有部分模板會限制 */
  invited: boolean;
}

export const taskDecisionLabels = {
  eligible: "可參與",
  inactive: "活動不在有效期間或已停止",
  "not-started": "活動尚未開始",
  "not-invited": "這個活動只提供給符合條件的會員",
  "unsupported-task": "此活動不提供品牌問卷",
  "invalid-task": "活動任務設定不完整",
  "already-claimed": "已領取點數",
  "quota-exhausted": "活動名額已用盡",
  "budget-insufficient": "活動剩餘預算不足",
  ...purchaseDecisionLabels,
  ...ticketDecisionLabels,
  "invalid-answers": `請為每題選擇有效的模擬答案，開放式題目請填寫 1–${SURVEY_TEXT_MAX} 字`,
} as const;

export type TaskDecision = keyof typeof taskDecisionLabels;
export type TaskRejection = Exclude<TaskDecision, "eligible">;
export type TaskEligibility = Exclude<TaskDecision, "invalid-answers" | PurchaseRejection | TicketRejection>;

export function taskGrantEligibility(campaign: GrantCampaign, today: string, usage: GrantUsage): TaskEligibility {
  if (!isVisibleToMembers(campaign, today)) return "inactive";
  if (isUpcoming(campaign, today)) return "not-started";
  const template = getTaskTemplate(campaign.templateId);
  const { reward, quota, budget } = campaign;
  if (!template || template.checkFields(campaign.templateFields).length > 0
    || reward === null || !Number.isSafeInteger(reward) || reward < template.minReward || reward > template.maxReward
    || quota === null || !Number.isSafeInteger(quota) || quota < 1
    || budget === null || !Number.isSafeInteger(budget) || budget < 1) return "invalid-task";
  if (usage.claimed) return "already-claimed";
  if (!usage.invited) return "not-invited";
  if (usage.issuedCount >= quota) return "quota-exhausted";
  if (reward > budget - usage.issuedPoints) return "budget-insufficient";
  return "eligible";
}

export function surveyEligibility(campaign: GrantCampaign, today: string, usage: GrantUsage): TaskEligibility {
  if (!getTaskTemplate(campaign.templateId)?.survey) {
    return isVisibleToMembers(campaign, today) ? "unsupported-task" : "inactive";
  }
  return taskGrantEligibility(campaign, today, usage);
}

export interface TaskDetail {
  campaignId: string;
  photoUrl: string | null;
  brandPhotoUrl: string | null;
  categoryId: string;
  name: string;
  copy: string;
  brand: { id: string; name: string };
  stores: { id: string; name: string }[];
  startDate: string | null;
  endDate: string | null;
  reward: number | null;
  /** 贈品說明；沒有贈品時是 null */
  giveaway: Giveaway | null;
  requirement: string;
  questions: SurveyQuestion[];
  eligibility: TaskEligibility;
  progress: "not-started" | "completed";
}

export interface PurchaseTaskDetail extends Omit<TaskDetail, "questions"> {
  kind: "purchase";
  minSpend: number | null;
  balance: number;
  transactions: PosTransactionOption[];
  /** 這個任務現在可以核銷的交易；多筆符合時取最近的一筆，沒有就是 null */
  redeemable: PosTransactionOption | null;
}

export interface TicketTaskDetail extends Omit<TaskDetail, "questions"> {
  kind: "ticket";
  balance: number;
  records: TicketRecordOption[];
}

export interface TaskCompletion {
  progress: "completed";
  balance: number;
  transaction: PointTransaction;
}

export type SurveyCompletion = TaskCompletion;

export interface VerificationRecord {
  id: number;
  memberId: string;
  templateId: string | null;
  result: "passed" | "rejected";
  reason: TaskRejection | null;
  displayTime: string;
  at: string;
}

/** 參與概況：會員很多時也只傳總數與最近幾筆 */
export interface CampaignParticipation {
  quota: number | null;
  budget: number | null;
  passed: number;
  issuedPoints: number;
  rejections: { reason: TaskRejection; count: number }[];
  /** 最近的驗證紀錄，新的在前；points 是這次驗證發出的點數，沒有發點時是 null */
  recent: (Pick<VerificationRecord, "id" | "memberId" | "result" | "reason" | "at"> & { points: number | null })[];
}

export const RECENT_RECORDS = 10;

export interface CampaignTaskRecords {
  verifications: VerificationRecord[];
  grants: PointGrantRecord[];
}
