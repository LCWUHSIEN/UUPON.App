import type { FieldSources } from "../shared/campaign-sources";
import type { Db } from "./db";

/** files 是以前從文件產生時的檔名；用關鍵字產生的活動是空的 */
export interface CampaignSource { planId: string; files: string[]; fields: FieldSources }

export function campaignSource(db: Db, campaignId: string): CampaignSource | null {
  const row = db.prepare("SELECT plan_id AS planId, files, fields FROM campaign_sources WHERE campaign_id = ?").get(campaignId) as
    { planId: string; files: string; fields: string } | undefined;
  return row ? { planId: row.planId, files: JSON.parse(row.files), fields: JSON.parse(row.fields) } : null;
}

/** 記下 AI 產生時每個欄位的來源，活動頁列出供審核 */
export function saveCampaignSource(db: Db, campaignId: string, { planId, files, fields }: CampaignSource) {
  db.prepare("INSERT INTO campaign_sources (campaign_id, plan_id, files, fields) VALUES (?, ?, ?, ?)")
    .run(campaignId, planId, JSON.stringify(files), JSON.stringify(fields));
}

/** 活動編號 → 同一次產生的編號 */
export function planIds(db: Db): Map<string, string> {
  return new Map(db.prepare("SELECT campaign_id, plan_id FROM campaign_sources").raw().all() as [string, string][]);
}
