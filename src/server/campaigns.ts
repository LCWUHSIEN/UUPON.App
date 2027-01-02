import { randomUUID } from "node:crypto";
import { placements, reviewCampaign, type CampaignDraft, type Violation } from "../shared/campaign";
import { withDefaultStores } from "../shared/campaign-draft";
import {
  actionsRequiringReason,
  applyAction,
  canEdit,
  displayStatus,
  isActionAvailable,
  type CampaignAction,
  type StoredStatus,
} from "../shared/lifecycle";
import { giveawayText } from "../shared/giveaway";
import { describeChanges, type FieldChange } from "../shared/operation-log";
import { getTaskTemplate } from "../shared/templates";
import { approvalUrgency, isStartPassed, publishPlan, rescheduleLateStart, type LateStart } from "../shared/schedule";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { imageUrl, storeImage } from "./images";
import { displayDate, wallClock } from "./settings";


interface CampaignRow {
  photo_image_id: string | null;
  id: string;
  status: StoredStatus;
  name: string;
  brand_id: string | null;
  template_id: string | null;
  template_fields: string;
  copy: string;
  publish_date: string | null;
  start_date: string | null;
  end_date: string | null;
  reward: number | null;
  quota: number | null;
  budget: number | null;
  placement: CampaignDraft["placement"];
  giveaway_name: string | null;
  giveaway_quantity: number | null;
  giveaway_pickup: string | null;
  return_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Campaign extends CampaignDraft {
  photoUrl: string | null;
  id: string;
  status: StoredStatus;
  returnReason: string | null;
  createdAt: string;
  updatedAt: string;
}


const fieldLabels: Record<keyof CampaignDraft, string> = {
  name: "活動名稱", brandId: "品牌", storeIds: "適用門市", templateId: "任務模板",
  templateFields: "任務內容", copy: "活動文案", publishDate: "發布日", startDate: "開始日", endDate: "結束日",
  reward: "獎勵點數", quota: "名額", budget: "預算", placement: "版位", giveaway: "贈品",
};

function toCampaign(db: Db, row: CampaignRow): Campaign {
  const storeIds = (
    db.prepare("SELECT store_id FROM campaign_stores WHERE campaign_id = ? ORDER BY store_id").all(row.id) as {
      store_id: string;
    }[]
  ).map((r) => r.store_id);
  return {
    id: row.id,
    photoUrl: imageUrl(row.photo_image_id),
    status: row.status,
    name: row.name,
    brandId: row.brand_id,
    storeIds,
    templateId: row.template_id,
    templateFields: JSON.parse(row.template_fields),
    copy: row.copy,
    publishDate: row.publish_date,
    startDate: row.start_date,
    endDate: row.end_date,
    reward: row.reward,
    quota: row.quota,
    budget: row.budget,
    placement: row.placement,
    giveaway: row.giveaway_name === null ? null
      : { name: row.giveaway_name, quantity: row.giveaway_quantity, pickup: row.giveaway_pickup ?? "" },
    returnReason: row.return_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findCampaign(db: Db, id: string): Campaign {
  const row = db.prepare("SELECT * FROM campaigns WHERE id = ?").get(id) as CampaignRow | undefined;
  if (!row) throw new HttpError(404, "找不到活動");
  return toCampaign(db, row);
}

export function listCampaigns(db: Db): Campaign[] {
  const rows = db.prepare("SELECT * FROM campaigns ORDER BY updated_at DESC, id").all() as CampaignRow[];
  return rows.map((r) => toCampaign(db, r));
}

function brandStores(db: Db): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const r of db.prepare("SELECT id, brand_id FROM stores").all() as { id: string; brand_id: string }[]) {
    (map[r.brand_id] ??= []).push(r.id);
  }
  return map;
}

export function reviewStored(db: Db, campaign: CampaignDraft): Violation[] {
  return reviewCampaign(campaign, { today: displayDate(db), brandStores: brandStores(db) });
}

export function logCampaignEvent(db: Db, campaignId: string, actor: string, action: string, detail = "") {
  log(db, campaignId, actor, action, detail);
}

function log(db: Db, campaignId: string, actor: string, action: string, detail = "") {
  db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)").run(
    campaignId, wallClock(), actor, action, detail,
  );
}

function writeFields(db: Db, id: string, draft: CampaignDraft) {
  db.prepare(
    `UPDATE campaigns SET name = ?, brand_id = ?, template_id = ?, template_fields = ?, copy = ?, publish_date = ?, start_date = ?,
       end_date = ?, reward = ?, quota = ?, budget = ?, placement = ?,
       giveaway_name = ?, giveaway_quantity = ?, giveaway_pickup = ?, updated_at = ? WHERE id = ?`,
  ).run(
    draft.name, draft.brandId, draft.templateId, JSON.stringify(draft.templateFields), draft.copy,
    draft.publishDate, draft.startDate, draft.endDate, draft.reward, draft.quota, draft.budget, draft.placement,
    draft.giveaway?.name ?? null, draft.giveaway?.quantity ?? null, draft.giveaway?.pickup ?? null,
    wallClock(), id,
  );
  db.prepare("DELETE FROM campaign_stores WHERE campaign_id = ?").run(id);
  const insert = db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, ?)");
  for (const storeId of new Set(draft.storeIds)) insert.run(id, storeId);
}

function checkReferences(db: Db, draft: CampaignDraft) {
  if (draft.brandId && !db.prepare("SELECT 1 FROM brands WHERE id = ?").get(draft.brandId)) {
    throw new HttpError(422, "找不到品牌");
  }
  for (const storeId of draft.storeIds) {
    if (!db.prepare("SELECT 1 FROM stores WHERE id = ?").get(storeId)) throw new HttpError(422, "找不到門市");
  }
}

/** 編號換成名稱，讓活動紀錄看得懂；任務內容的結構較複雜，只記欄位名稱 */
function fieldChange(db: Db, field: keyof CampaignDraft, before: CampaignDraft, after: CampaignDraft): FieldChange {
  const nameOf = (table: "brands" | "stores", id: string | null) =>
    id ? (db.prepare(`SELECT name FROM ${table} WHERE id = ?`).pluck().get(id) as string | undefined) ?? id : "";
  const show = (d: CampaignDraft): string => {
    if (field === "brandId") return nameOf("brands", d.brandId);
    if (field === "storeIds") return d.storeIds.map((id) => nameOf("stores", id)).join("、");
    if (field === "templateId") return getTaskTemplate(d.templateId)?.name ?? d.templateId ?? "";
    if (field === "placement") return d.placement ? placements[d.placement] : "";
    if (field === "giveaway") return d.giveaway ? [giveawayText(d.giveaway), d.giveaway.pickup].filter(Boolean).join("，") : "";
    return String(d[field] ?? "");
  };
  const label = fieldLabels[field];
  return field === "templateFields" ? { label } : { label, before: show(before), after: show(after) };
}

/** 只在建立或修改活動的交易內呼叫。副本使用新的圖片編號。 */
function savePhoto(db: Db, id: string, actor: string, photo?: Uint8Array | null, copyFrom?: string) {
  let sourceLabel: string | null = null;
  if (photo === undefined && copyFrom) {
    const source = db.prepare("SELECT i.data, i.generated_by FROM campaigns c LEFT JOIN images i ON i.id = c.photo_image_id WHERE c.id = ?")
      .get(copyFrom) as { data: Buffer | null; generated_by: string | null } | undefined;
    if (!source) throw new HttpError(404, "找不到來源活動");
    photo = source.data;
    sourceLabel = source.generated_by;
  }
  if (photo === undefined) return;
  const old = db.prepare("SELECT photo_image_id FROM campaigns WHERE id = ?").pluck().get(id);
  if (!old && !photo) return;
  const next = photo ? storeImage(db, photo) : null;
  db.prepare("UPDATE campaigns SET photo_image_id = ?, updated_at = ? WHERE id = ?").run(next, wallClock(), id);
  if (next && sourceLabel) db.prepare("UPDATE images SET generated_by = ? WHERE id = ?").run(sourceLabel, next);
  if (old) db.prepare("DELETE FROM images WHERE id = ?").run(old);
  log(db, id, actor, photo ? "upload-image" : "remove-image", "活動圖片");
}

export function createCampaign(db: Db, actor: string, input: CampaignDraft, photo?: Uint8Array | null, copyFrom?: string): Campaign {
  const draft = withDefaultStores(input, brandStores(db));
  checkReferences(db, draft);
  const id = randomUUID();
  const now = wallClock();
  db.transaction(() => {
    db.prepare("INSERT INTO campaigns (id, status, created_at, updated_at) VALUES (?, 'draft', ?, ?)").run(id, now, now);
    writeFields(db, id, draft);
    log(db, id, actor, "create");
    savePhoto(db, id, actor, photo, copyFrom);
  })();
  return findCampaign(db, id);
}

export function updateCampaign(db: Db, id: string, actor: string, input: CampaignDraft, photo?: Uint8Array | null): Campaign {
  const draft = withDefaultStores(input, brandStores(db));
  const before = findCampaign(db, id);
  if (!canEdit(before.status)) throw new HttpError(409, "只有草稿和待審核的活動可以修改");
  checkReferences(db, draft);
  const normalized = { ...draft, storeIds: [...new Set(draft.storeIds)].sort() };
  const changed = (Object.keys(fieldLabels) as (keyof CampaignDraft)[]).filter((f) => JSON.stringify(before[f]) !== JSON.stringify(normalized[f]));
  if (changed.length === 0 && photo === undefined) return before;
  db.transaction(() => {
    savePhoto(db, id, actor, photo);
    if (!changed.length) return;
    writeFields(db, id, normalized);
    log(db, id, actor, "edit", describeChanges(changed.map((f) => fieldChange(db, f, before, normalized))));
  })();
  return findCampaign(db, id);
}

export function performAction(db: Db, id: string, actor: string, action: CampaignAction, reason?: string, lateStart?: LateStart): Campaign {
  const campaign = findCampaign(db, id);
  const today = displayDate(db);
  const result = applyAction(campaign.status, action);
  if (!result.ok) throw new HttpError(409, result.message);
  if (!isActionAvailable(action, displayStatus(campaign, today))) throw new HttpError(409, "會員已經看得到這個活動，不能取消排程，請改用下架");
  const trimmed = reason?.trim() ?? "";
  if (actionsRequiringReason.includes(action) && trimmed === "") throw new HttpError(422, "請填寫原因");
  // 核准時依選擇調整期間後再檢查，避免活動天數在沒人注意時變少
  const approved = action === "approve-and-publish" && lateStart ? rescheduleLateStart(campaign, today, lateStart) : campaign;
  let detail = trimmed;
  if (action === "approve-and-publish") {
    if (isStartPassed(approved, today)) {
      const message = `開始日 ${approved.startDate} 已過，請選擇今天開始或整段順延`;
      throw new HttpError(422, message, [{ code: "start-passed", message }]);
    }
    const violations = reviewStored(db, approved);
    if (violations.length > 0) throw new HttpError(422, "未通過審核規則", violations);
    detail = [trimmed, publishPlan(approved, today)].filter(Boolean).join("；");
  }
  db.transaction(() => {
    if (approved !== campaign) {
      writeFields(db, id, approved);
      const fields = (["publishDate", "startDate", "endDate"] as const).filter((f) => campaign[f] !== approved[f]);
      log(db, id, actor, "edit", describeChanges(fields.map((f) => fieldChange(db, f, campaign, approved))));
    }
    db.prepare("UPDATE campaigns SET status = ?, return_reason = ?, updated_at = ? WHERE id = ?").run(
      result.status,
      nextReturnReason(action, trimmed, campaign.returnReason),
      wallClock(),
      id,
    );
    log(db, id, actor, action, detail);
  })();
  return findCampaign(db, id);
}

/** 退回時記下原因，重新送審或發布時清除，其他動作保留 */
function nextReturnReason(action: CampaignAction, reason: string, current: string | null): string | null {
  if (action === "return" || action === "unschedule") return reason;
  if (action === "submit" || action === "approve-and-publish") return null;
  return current;
}

export interface LogEntry {
  at: string;
  actor: string;
  action: string;
  detail: string;
}

export function campaignLog(db: Db, id: string): LogEntry[] {
  return db.prepare("SELECT at, actor, action, detail FROM campaign_log WHERE campaign_id = ? ORDER BY id").all(id) as LogEntry[];
}

export function withDisplayStatus(db: Db, c: Campaign) {
  const today = displayDate(db);
  return { ...c, displayStatus: displayStatus(c, today), approvalUrgency: approvalUrgency(c, today) };
}
