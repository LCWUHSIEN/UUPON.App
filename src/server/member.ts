import { isUpcoming, isVisibleToMembers } from "../shared/lifecycle";
import { TASK_GRANT_SOURCE } from "../shared/points";
import { isOpenAt, type WeeklyHours } from "../shared/hours";
import { findCampaign, listCampaigns, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { imageUrl } from "./images";
import { isInvited } from "./invitations";
import { easyTasks } from "./recommendations";
import { displayDate, getDisplayTime } from "./settings";

interface BrandRow {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  description: string;
  logo_image_id: string | null;
  photo_image_id: string | null;
}

const brandQuery = `SELECT b.id, b.name, b.category_id, c.name AS category_name, b.description, b.logo_image_id, b.photo_image_id
  FROM brands b JOIN categories c ON c.id = b.category_id`;

const toBrand = (r: BrandRow) => ({
  id: r.id,
  name: r.name,
  category: { id: r.category_id, name: r.category_name },
  description: r.description,
  logoUrl: imageUrl(r.logo_image_id),
  photoUrl: imageUrl(r.photo_image_id),
});

/** 會員看得到的活動，包含還沒開始的預告；只給部分會員的任務，不符合的會員看不到 */
export function visibleCampaigns(db: Db, memberId: string): Campaign[] {
  const today = displayDate(db);
  return listCampaigns(db).filter((c) => isVisibleToMembers(c, today) && isInvited(db, memberId, c));
}

export function memberCampaign(db: Db, c: Campaign) {
  const brand = db.prepare(`${brandQuery} WHERE b.id = ?`).get(c.brandId) as BrandRow;
  return {
    id: c.id,
    photoUrl: c.photoUrl,
    name: c.name,
    copy: c.copy,
    templateId: c.templateId,
    reward: c.reward,
    startDate: c.startDate,
    endDate: c.endDate,
    upcoming: isUpcoming(c, displayDate(db)),
    placement: c.placement,
    stores: c.storeIds.map((id) => db.prepare("SELECT id, name FROM stores WHERE id = ?").get(id) as { id: string; name: string }),
    brand: toBrand(brand),
  };
}

export function memberHome(db: Db, memberId: string, categoryId?: string) {
  const campaigns = visibleCampaigns(db, memberId)
    .map((c) => memberCampaign(db, c))
    .filter((c) => !categoryId || c.brand.category.id === categoryId);
  const easy = easyTasks(db, memberId)
    .map(({ id, questionCount }) => ({ ...memberCampaign(db, findCampaign(db, id)), questionCount }));
  return { displayTime: getDisplayTime(db), campaigns, easyTasks: easy };
}

/** 會員已完成（已取得點數）的任務，最近完成的在前。任務結束後仍列出。 */
export function memberCompletedTasks(db: Db, memberId: string) {
  const rows = db.prepare(
    `SELECT campaign_id AS campaignId, at AS completedAt, delta AS pointsEarned
     FROM point_transactions WHERE member_id = ? AND source_kind = '${TASK_GRANT_SOURCE}'
     ORDER BY at DESC, rowid DESC`,
  ).all(memberId) as { campaignId: string; completedAt: string; pointsEarned: number }[];
  return rows.map(({ campaignId, ...rest }) => ({ ...memberCampaign(db, findCampaign(db, campaignId)), ...rest }));
}

export function brandDirectory(db: Db, categoryId?: string) {
  const rows = db.prepare(`${brandQuery} ORDER BY c.sort_order, b.name`).all() as BrandRow[];
  return rows.map(toBrand).filter((b) => !categoryId || b.category.id === categoryId);
}

interface StoreRow {
  id: string;
  brand_id: string;
  name: string;
  address: string;
  hours: string;
}

function memberStore(db: Db, r: StoreRow) {
  const hours = JSON.parse(r.hours) as WeeklyHours;
  return {
    id: r.id,
    brandId: r.brand_id,
    name: r.name,
    address: r.address,
    hours,
    openNow: isOpenAt(hours, getDisplayTime(db)),
  };
}

export function brandPage(db: Db, memberId: string, brandId: string) {
  const row = db.prepare(`${brandQuery} WHERE b.id = ?`).get(brandId) as BrandRow | undefined;
  if (!row) return null;
  const stores = (db.prepare("SELECT * FROM stores WHERE brand_id = ? ORDER BY name").all(brandId) as StoreRow[]).map(
    (s) => memberStore(db, s),
  );
  const campaigns = visibleCampaigns(db, memberId)
    .filter((c) => c.brandId === brandId)
    .map((c) => memberCampaign(db, c));
  return { brand: toBrand(row), stores, campaigns };
}

export function storePage(db: Db, storeId: string) {
  const row = db.prepare("SELECT * FROM stores WHERE id = ?").get(storeId) as StoreRow | undefined;
  if (!row) return null;
  const brand = db.prepare(`${brandQuery} WHERE b.id = ?`).get(row.brand_id) as BrandRow;
  return { store: memberStore(db, row), brand: toBrand(brand) };
}
