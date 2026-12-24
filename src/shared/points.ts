export const TASK_GRANT_SOURCE = "task-grant";
/** 重建示範資料時預先給示範會員的點數，不是任務獎勵 */
export const DEMO_OPENING_SOURCE = "demo-opening";

export interface PointTransaction {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  /** 任務模板，用來標示任務性質；不是任務的異動（例如兌換）為 null */
  templateId: string | null;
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
