export const TASK_GRANT_SOURCE = "task-grant";

export interface PointTransaction {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  sourceKind: string;
  sourceId: string;
  sourceLabel?: string | null;
  delta: number;
  at: string;
}

export interface PointSummary {
  balance: number;
  transactions: PointTransaction[];
}

export interface PointGrantRecord {
  id: string;
  memberId: string;
  verificationId: number | null;
  delta: number;
  at: string;
}
