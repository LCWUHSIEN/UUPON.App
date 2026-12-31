import { randomUUID } from "node:crypto";
import { completeProposal, fieldsToReview, type BusyPeriod, type FieldSources } from "../shared/campaign-plan";
import { MAX_DOCUMENT_CHARS, MAX_DOCUMENTS, readDocument } from "../shared/documents";
import { aiCampaignPlanSchema } from "../shared/schemas";
import { taskTemplates } from "../shared/templates";
import type { CampaignPlanProvider, PlanFile } from "./ai/campaign-plan";
import { failAi, invalidOutput } from "./ai/failure";
import { registerAiDraft } from "./campaign-draft";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { displayDate } from "./settings";

export interface CampaignSource { planId: string; files: string[]; fields: FieldSources }

/** 檢查上傳的檔案並讀出內容；有任何一個不能用就說明原因，不建立活動 */
export async function readPlanFiles(uploads: File[]): Promise<PlanFile[]> {
  if (uploads.length > MAX_DOCUMENTS) throw new HttpError(422, `一次最多上傳 ${MAX_DOCUMENTS} 個檔案`);
  const files = await Promise.all(uploads.map(async (upload): Promise<PlanFile> => {
    const data = new Uint8Array(await upload.arrayBuffer());
    const name = upload.name.slice(0, 100);
    const content = readDocument(name, data);
    if (content.kind === "rejected") throw new HttpError(422, content.message);
    return content.kind === "text" ? { name, ...content } : { name, ...content, data };
  }));
  const chars = files.reduce((sum, f) => sum + (f.kind === "text" ? f.text.length : 0), 0);
  if (chars > MAX_DOCUMENT_CHARS) throw new HttpError(422, `文字內容太長，合計最多 ${MAX_DOCUMENT_CHARS.toLocaleString("en-US")} 字，請分次上傳`);
  return files;
}

function loadBrands(db: Db) {
  const rows = <T>(sql: string) => db.prepare(sql).all() as T[];
  const stores = rows<{ id: string; brandId: string; name: string }>("SELECT id, brand_id AS brandId, name FROM stores ORDER BY id");
  const products = rows<{ brandId: string; name: string }>("SELECT brand_id AS brandId, name FROM products ORDER BY id");
  return rows<{ id: string; name: string; description: string }>("SELECT id, name, description FROM brands ORDER BY id").map((b) => ({
    ...b,
    products: products.filter((p) => p.brandId === b.id).map((p) => p.name),
    stores: stores.filter((s) => s.brandId === b.id).map(({ id, name }) => ({ id, name })),
  }));
}

/** 還沒結束、也沒有取消或下架的活動 */
const busyPeriods = (db: Db, today: string) => db.prepare(
  `SELECT brand_id AS brandId, name, start_date AS startDate, end_date AS endDate FROM campaigns
   WHERE status IN ('draft', 'pending', 'published') AND brand_id IS NOT NULL AND start_date IS NOT NULL AND end_date >= ? ORDER BY start_date, id`,
).all(today) as BusyPeriod[];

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

/** 讀文件與補充說明，一次建立多個活動。AI 失敗時不建立任何活動。檔案用完就丟，只留檔名與依據。 */
export async function generateCampaignPlan(
  db: Db, input: { actor: string; note: string; autoPublish: boolean; files: PlanFile[] }, provider: CampaignPlanProvider,
) {
  const { actor, note, files } = input;
  if (files.length === 0 && note === "") throw new HttpError(422, "請上傳檔案，或填寫補充說明");
  const brands = loadBrands(db);
  const plan = await (async () => {
    try {
      const parsed = aiCampaignPlanSchema.safeParse(await provider.generate({
        today: displayDate(db), note, files, brands,
        templates: Object.values(taskTemplates).map(({ id, name, maxDays, minReward, maxReward, fields, ...t }) => ({
          id, name, maxDays, minReward, maxReward, fields, requirement: t.requirement(t.draftFields({ brandName: "品牌", goal: "", constraints: "" })),
        })),
      }));
      if (!parsed.success) throw invalidOutput(parsed.error);
      return parsed.data;
    } catch (error) {
      return failAi(db, error, {
        source: "campaign-plan", provider: provider.name, reasonFor: "admin",
        message: "AI 暫時無法讀取內容，還沒有建立任何活動，你選的檔案與說明都還在，可重試或手動建立活動。",
      });
    }
  })();

  const planId = randomUUID();
  const fileNames = files.map((f) => f.name);
  // 整批放在同一筆交易：中途出錯時不會只建立一部分
  const items = db.transaction(() => {
    const today = displayDate(db);
    const busy = busyPeriods(db, today);
    return plan.campaigns.map((proposal) => {
      const { draft, sources } = completeProposal(proposal, {
        today, note, busy,
        documentText: files.flatMap((f) => (f.kind === "text" ? [f.text] : [])).join("\n"),
        unreadable: files.some((f) => f.kind === "media"),
        brands: brands.map((b) => ({ id: b.id, name: b.name, storeIds: b.stores.map((s) => s.id) })),
      });
      // 同一批的活動也互相避開
      if (draft.brandId && draft.startDate && draft.endDate) busy.push({ brandId: draft.brandId, name: draft.name, startDate: draft.startDate, endDate: draft.endDate });
      busy.sort((a, b) => a.startDate.localeCompare(b.startDate));
      const toConfirm = fieldsToReview(draft, sources);
      const result = registerAiDraft(db, {
        draft, actor, provider, autoPublish: input.autoPublish && toConfirm.length === 0,
        note: fileNames.length > 0 ? `依據檔案：${fileNames.join("、")}` : "依據補充說明",
      });
      saveCampaignSource(db, result.campaign.id, { planId, files: fileNames, fields: sources });
      return { ...result, sources, toConfirm };
    });
  }).immediate();
  return { planId, items, skipped: plan.skipped, ai: { provider: provider.name, simulated: provider.simulated } };
}
