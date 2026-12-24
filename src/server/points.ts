import { randomUUID } from "node:crypto";
import { BIRTHDAY_GIFT_SOURCE } from "../shared/birthday";
import { CHECK_IN_SOURCE } from "../shared/check-in";
import { DEMO_OPENING_SOURCE, TASK_GRANT_SOURCE, type PointGrantRecord, type PointSummary, type PointTransaction } from "../shared/points";
import { REDEMPTION_SOURCE } from "../shared/redemption";
import type { GrantUsage } from "../shared/task-verification";
import type { Campaign } from "./campaigns";
import type { Db } from "./db";
import { isInvited } from "./invitations";

export function pointBalance(db: Db, memberId: string): number {
  return db.prepare(
    "SELECT COALESCE(SUM(delta), 0) FROM point_transactions WHERE member_id = ?",
  ).pluck().get(memberId) as number;
}

export function memberPoints(db: Db, memberId: string): PointSummary {
  return db.transaction(() => {
    const transactions = db.prepare(
      `SELECT p.id, p.campaign_id AS campaignId, c.name AS campaignName, c.template_id AS templateId, p.source_kind AS sourceKind,
              p.source_id AS sourceId, r.item_name AS sourceLabel, p.delta, p.at
       FROM point_transactions p LEFT JOIN campaigns c ON c.id = p.campaign_id
       LEFT JOIN redemptions r ON p.source_kind = ? AND r.id = p.source_id AND r.member_id = p.member_id
       WHERE p.member_id = ? ORDER BY p.at DESC, p.id DESC`,
    ).all(REDEMPTION_SOURCE, memberId) as (PointTransaction & { sourceLabel: string | null })[];
    const history = transactions.map(({ sourceLabel, ...entry }) => {
      const label = sourceLabels[entry.sourceKind] ?? sourceLabel;
      return label === null ? entry : { ...entry, sourceLabel: label };
    });
    return { balance: pointBalance(db, memberId), transactions: history };
  })();
}

export function grantUsage(db: Db, memberId: string, campaign: Campaign): GrantUsage {
  const row = db.prepare(
    `SELECT COUNT(*) AS issuedCount, COALESCE(SUM(delta), 0) AS issuedPoints,
            COALESCE(MAX(member_id = ?), 0) AS claimed
     FROM point_transactions WHERE campaign_id = ? AND source_kind = '${TASK_GRANT_SOURCE}'`,
  ).get(memberId, campaign.id) as { issuedCount: number; issuedPoints: number; claimed: number };
  return { ...row, claimed: row.claimed === 1, invited: isInvited(db, memberId, campaign) };
}

interface PointEntry extends Omit<PointTransaction, "id" | "campaignName" | "templateId" | "sourceLabel"> {
  memberId: string;
  verificationId?: number;
}

const sourceLabels: Record<string, string> = { [DEMO_OPENING_SOURCE]: "示範點數", [BIRTHDAY_GIFT_SOURCE]: "生日禮", [CHECK_IN_SOURCE]: "每日簽到" };

/** 由呼叫端在同一筆交易內驗證資格並寫入相關資料。 */
export function appendPointTransaction(db: Db, entry: PointEntry): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO point_transactions (id, member_id, campaign_id, verification_id, source_kind, source_id, delta, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, entry.memberId, entry.campaignId, entry.verificationId ?? null,
    entry.sourceKind, entry.sourceId, entry.delta, entry.at);
  return id;
}

export function campaignGrants(db: Db, campaignId: string): PointGrantRecord[] {
  return db.prepare(
    `SELECT id, member_id AS memberId, verification_id AS verificationId, delta, at
     FROM point_transactions WHERE campaign_id = ? AND source_kind = '${TASK_GRANT_SOURCE}' ORDER BY at, id`,
  ).all(campaignId) as PointGrantRecord[];
}
