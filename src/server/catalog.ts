import { randomUUID } from "node:crypto";
import { describeChanges } from "../shared/operation-log";
import { HttpError } from "./errors";
import type { Db } from "./db";
import { imageUrl } from "./images";
import { logOperation } from "./operations";

type Kind = "brand" | "product" | "audience" | "store";

interface Spec {
  table: string;
  /** API 欄位 → 資料表欄位 */
  columns: Record<string, string>;
  json?: string[];
  /** API 欄位 → 圖片編號的資料表欄位。只能用圖片 API 修改 */
  images?: Record<string, string>;
  order: string;
}

const specs: Record<Kind, Spec> = {
  brand: { table: "brands", columns: { name: "name", categoryId: "category_id", description: "description", voice: "voice" },
    images: { logoUrl: "logo_image_id", photoUrl: "photo_image_id" }, order: "name" },
  product: { table: "products", columns: { brandId: "brand_id", name: "name", description: "description" },
    images: { photoUrl: "photo_image_id" }, order: "brand_id, name" },
  audience: { table: "audiences", columns: { name: "name", description: "description" }, order: "name" },
  store: {
    table: "stores",
    columns: { brandId: "brand_id", name: "name", address: "address", lat: "lat", lng: "lng", hours: "hours" },
    json: ["hours"],
    order: "brand_id, name",
  },
};

const fieldLabels: Record<string, string> = {
  name: "名稱", categoryId: "品牌類別", description: "說明", voice: "品牌語氣", brandId: "品牌", address: "地址", lat: "緯度", lng: "經度", hours: "營業時間",
};

/** 點鑽管理端維護的品牌、產品或服務、目標客群與門市。 */
export function createCatalog(db: Db) {
  const toItem = (kind: Kind, row: Record<string, unknown>) => {
    const spec = specs[kind];
    const item: Record<string, unknown> = { id: row.id };
    for (const [key, col] of Object.entries(spec.columns)) {
      item[key] = spec.json?.includes(key) ? JSON.parse(row[col] as string) : row[col];
    }
    for (const [key, col] of Object.entries(spec.images ?? {})) item[key] = imageUrl(row[col]);
    return item;
  };
  const values = (kind: Kind, data: Record<string, unknown>) =>
    Object.keys(specs[kind].columns).map((key) =>
      specs[kind].json?.includes(key) ? JSON.stringify(data[key]) : (data[key] ?? null),
    );
  const get = (kind: Kind, id: string) => {
    const row = db.prepare(`SELECT * FROM ${specs[kind].table} WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!row) throw new HttpError(404, "找不到資料");
    return toItem(kind, row);
  };
  const checkRefs = (data: Record<string, unknown>) => {
    if ("brandId" in data && !db.prepare("SELECT 1 FROM brands WHERE id = ?").get(data.brandId)) {
      throw new HttpError(422, "找不到品牌");
    }
    if ("categoryId" in data && !db.prepare("SELECT 1 FROM categories WHERE id = ?").get(data.categoryId)) {
      throw new HttpError(422, "找不到品牌類別");
    }
  };

  const show = (key: string, value: unknown): string => {
    const table = { brandId: "brands", categoryId: "categories" }[key];
    const name = table && db.prepare(`SELECT name FROM ${table} WHERE id = ?`).pluck().get(value) as string | undefined;
    return name ?? String(value ?? "");
  };

  return {
    get,
    categories: () => db.prepare("SELECT id, name FROM categories ORDER BY sort_order").all(),
    list: (kind: Kind) =>
      (db.prepare(`SELECT * FROM ${specs[kind].table} ORDER BY ${specs[kind].order}`).all() as Record<string, unknown>[]).map(
        (r) => toItem(kind, r),
      ),
    create: (kind: Kind, data: Record<string, unknown>, actor: string) => db.transaction(() => {
      checkRefs(data);
      const id = `${kind}-${randomUUID().slice(0, 8)}`;
      const cols = Object.values(specs[kind].columns);
      db.prepare(
        `INSERT INTO ${specs[kind].table} (id, ${cols.join(", ")}) VALUES (?, ${cols.map(() => "?").join(", ")})`,
      ).run(id, ...values(kind, data));
      logOperation(db, actor, "create", { kind, id, name: String(data.name) });
      return get(kind, id);
    })(),
    update: (kind: Kind, id: string, data: Record<string, unknown>, actor: string) => db.transaction(() => {
      const before = get(kind, id);
      checkRefs(data);
      const cols = Object.values(specs[kind].columns);
      db.prepare(`UPDATE ${specs[kind].table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).run(
        ...values(kind, data),
        id,
      );
      const after = get(kind, id);
      const changes = Object.keys(specs[kind].columns)
        .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
        .map((key) => specs[kind].json?.includes(key)
          ? { label: fieldLabels[key] }
          : { label: fieldLabels[key], before: show(key, before[key]), after: show(key, after[key]) });
      if (changes.length > 0) logOperation(db, actor, "edit", { kind, id, name: String(after.name) }, describeChanges(changes));
      return after;
    })(),
  };
}
