import { randomUUID } from "node:crypto";
import { detectImageType } from "../shared/images";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { logOperation } from "./operations";

/** 可以放圖片的位置：對象（品牌、產品）與欄位 */
export const imageSlots = [
  { path: "brands", slot: "logo", kind: "brand", table: "brands", column: "logo_image_id", label: "商標" },
  { path: "brands", slot: "photo", kind: "brand", table: "brands", column: "photo_image_id", label: "活動圖" },
  { path: "products", slot: "photo", kind: "product", table: "products", column: "photo_image_id", label: "商品圖" },
] as const;
type ImageSlot = (typeof imageSlots)[number];

/** 圖片網址。每次上傳都是新的編號，所以瀏覽器可以一直沿用已下載的圖片。 */
export const imageUrl = (id: unknown): string | null => (typeof id === "string" ? `/api/images/${id}` : null);

export function storeImage(db: Db, bytes: Uint8Array): string {
  const id = randomUUID();
  db.prepare("INSERT INTO images (id, content_type, data) VALUES (?, ?, ?)").run(id, detectImageType(bytes), Buffer.from(bytes));
  return id;
}

/** 換成新的圖片，或傳入 null 移除；舊圖同時刪除 */
export function replaceImage(db: Db, { kind, table, column, label }: ImageSlot, ownerId: string, bytes: Uint8Array | null, actor: string): void {
  db.transaction(() => {
    const owner = db.prepare(`SELECT name, ${column} AS imageId FROM ${table} WHERE id = ?`).get(ownerId) as { name: string; imageId: string | null } | undefined;
    if (!owner) throw new HttpError(404, "找不到資料");
    const id = bytes ? storeImage(db, bytes) : null;
    db.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`).run(id, ownerId);
    if (owner.imageId) db.prepare("DELETE FROM images WHERE id = ?").run(owner.imageId);
    if (bytes || owner.imageId) logOperation(db, actor, bytes ? "upload-image" : "remove-image", { kind, id: ownerId, name: owner.name }, label);
  })();
}

export function readImage(db: Db, id: string): { contentType: string; data: Uint8Array<ArrayBuffer> } {
  const row = db.prepare("SELECT content_type AS contentType, data FROM images WHERE id = ?").get(id) as
    { contentType: string; data: Buffer } | undefined;
  if (!row) throw new HttpError(404, "找不到圖片");
  return { contentType: row.contentType, data: new Uint8Array(row.data) };
}
