import { checkInProgress, type CheckInProgress } from "../shared/check-in";
import { taskGrantEligibility, type CheckInResult, type TaskRejection } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { findCampaign, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { grantUsage, pointBalance } from "./points";
import { displayDate, wallClock } from "./settings";
import { completeWithEvidence } from "./task-grants";

export function memberCheckIns(db: Db, memberId: string, campaign: Campaign, requiredDays: number): CheckInProgress {
  const dates = db.prepare("SELECT date FROM check_ins WHERE member_id = ? AND campaign_id = ? ORDER BY date").pluck()
    .all(memberId, campaign.id) as string[];
  const today = displayDate(db);
  return checkInProgress(dates, requiredDays, today, campaign.endDate ?? today);
}

/** 簽到：同一個展示日期重複簽到不會多算。集滿時在同一筆交易發點。 */
export function submitCheckIn(db: Db, memberId: string, campaignId: string): CheckInResult {
  const result = db.transaction((): CheckInResult | { reason: TaskRejection } => {
    const campaign = findCampaign(db, campaignId);
    const requiredDays = getTaskTemplate(campaign.templateId)?.checkIn?.requiredDays(campaign.templateFields);
    if (requiredDays === undefined) throw new HttpError(404, "找不到可參與的簽到任務");
    const today = displayDate(db);
    const eligibility = taskGrantEligibility(campaign, today, grantUsage(db, memberId, campaign));
    if (eligibility !== "eligible") return { reason: eligibility };
    db.prepare("INSERT OR IGNORE INTO check_ins (member_id, campaign_id, date, at) VALUES (?, ?, ?, ?)")
      .run(memberId, campaignId, today, wallClock());
    const progress = memberCheckIns(db, memberId, campaign, requiredDays);
    const completion = progress.dates.length >= requiredDays
      ? completeWithEvidence(db, memberId, campaignId, () => ({ sourceId: `check-in:${campaignId}:${memberId}` })) : null;
    return { checkIn: progress, balance: pointBalance(db, memberId), completion };
  }).immediate();
  if (!("reason" in result)) return result;
  // 不能參加的原因要留下驗證紀錄，所以在上面的交易結束後另外寫入並回報
  const { reason } = result;
  completeWithEvidence(db, memberId, campaignId, () => ({ reason }));
  throw new Error("Ineligible check-in was not rejected");
}
