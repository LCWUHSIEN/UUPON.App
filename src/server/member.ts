import { isVisibleToMembers } from "../shared/lifecycle";
import { isOpenAt, type WeeklyHours } from "../shared/hours";
import { getTaskTemplate } from "../shared/templates";
import { listCampaigns, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { hasPosTransactions } from "./purchases";
import { displayDate, getDisplayTime } from "./settings";

interface BrandRow {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  description: string;
}

const brandQuery = `SELECT b.id, b.name, b.category_id, c.name AS category_name, b.description
  FROM brands b JOIN categories c ON c.id = b.category_id`;

const toBrand = (r: BrandRow) => ({
  id: r.id,
  name: r.name,
  category: { id: r.category_id, name: r.category_name },
  description: r.description,
});

function visibleCampaigns(db: Db): Campaign[] {
  const today = displayDate(db);
  return listCampaigns(db).filter((c) => isVisibleToMembers(c, today));
}

function memberCampaign(db: Db, c: Campaign) {
  const brand = db.prepare(`${brandQuery} WHERE b.id = ?`).get(c.brandId) as BrandRow;
  return {
    id: c.id,
    name: c.name,
    copy: c.copy,
    templateId: c.templateId,
    ...(getTaskTemplate(c.templateId)?.purchase ? { purchaseReady: hasPosTransactions(db) } : {}),
    reward: c.reward,
    startDate: c.startDate,
    endDate: c.endDate,
    placement: c.placement,
    stores: c.storeIds.map((id) => db.prepare("SELECT id, name FROM stores WHERE id = ?").get(id) as { id: string; name: string }),
    brand: toBrand(brand),
  };
}

export function memberHome(db: Db, categoryId?: string) {
  const campaigns = visibleCampaigns(db)
    .map((c) => memberCampaign(db, c))
    .filter((c) => !categoryId || c.brand.category.id === categoryId);
  return { displayTime: getDisplayTime(db), campaigns };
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

export function brandPage(db: Db, brandId: string) {
  const row = db.prepare(`${brandQuery} WHERE b.id = ?`).get(brandId) as BrandRow | undefined;
  if (!row) return null;
  const stores = (db.prepare("SELECT * FROM stores WHERE brand_id = ? ORDER BY name").all(brandId) as StoreRow[]).map(
    (s) => memberStore(db, s),
  );
  const campaigns = visibleCampaigns(db)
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
