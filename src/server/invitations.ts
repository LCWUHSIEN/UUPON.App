import { getTaskTemplate } from "../shared/templates";
import type { Campaign } from "./campaigns";
import type { Db } from "./db";
import { getDisplayTime } from "./settings";

/** 會員在這個品牌所有已完成交易的時間，由舊到新 */
export function purchaseHistory(db: Db, memberId: string, brandId: string | null): string[] {
  return db.prepare("SELECT occurred_at FROM pos_transactions WHERE member_id = ? AND brand_id = ? AND state = 'completed' ORDER BY occurred_at")
    .pluck().all(memberId, brandId) as string[];
}

/** 會員是不是活動的對象；由任務模板決定，大部分任務不限制。at：改用其他時間判斷，省略時用展示時間 */
export function isInvited(db: Db, memberId: string, campaign: Campaign, at = getDisplayTime(db)): boolean {
  const invites = getTaskTemplate(campaign.templateId)?.purchase?.invites;
  return !invites || invites(campaign, at, purchaseHistory(db, memberId, campaign.brandId));
}
