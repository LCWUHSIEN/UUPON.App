import { detectImageType, GENERATION_LIMIT, imageTheme, MAX_GENERATED_IMAGE_BYTES, MISSING_THEME_MESSAGE, type ImageGeneration } from "../shared/images";
import { canEdit } from "../shared/lifecycle";
import { AiError, failAi } from "./ai/failure";
import type { ImageProvider } from "./ai/image";
import { findCampaign, logCampaignEvent } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { storeImage } from "./images";
import { wallClock } from "./settings";

export function campaignImages(db: Db, provider: ImageProvider) {
  const pending = new Set<string>();
  function state(id: string): ImageGeneration {
    const row = db.prepare(`SELECT generated_count AS count, generated_by AS source
      FROM campaigns LEFT JOIN images ON photo_image_id = images.id WHERE campaigns.id = ?`)
      .get(id) as Pick<ImageGeneration, "count" | "source">;
    const choices = db.prepare(`SELECT image_id AS id, '/api/images/' || image_id AS url, generated_by AS source
      FROM campaign_image_choices c JOIN images i ON i.id = c.image_id WHERE campaign_id = ? ORDER BY c.rowid`)
      .all(id) as ImageGeneration["choices"];
    return { ...row, choices, notice: provider.notice };
  }

  function editable(id: string) {
    const campaign = findCampaign(db, id);
    if (!canEdit(campaign.status)) throw new HttpError(409, "只有草稿和待審核的活動可以修改");
    return campaign;
  }

  function check(id: string, expected: number) {
    const campaign = editable(id);
    const { count } = state(id);
    if (count >= GENERATION_LIMIT || count !== expected) throw new HttpError(409, "圖片數量已變更或已達上限，請重新整理。");
    return campaign;
  }

  async function generate(id: string, count: number, actor: string) {
    const { name, copy, brandId } = check(id, count);
    if (!imageTheme({ name, copy })) throw new HttpError(422, MISSING_THEME_MESSAGE);
    if (pending.has(id)) throw new HttpError(409, "圖片產生中，請稍候。");
    const brand = db.prepare("SELECT c.name AS category, b.description FROM brands b JOIN categories c ON c.id = b.category_id WHERE b.id = ?")
      .get(brandId) as { category: string; description: string } | undefined;
    pending.add(id);
    try {
      const fail = (error: AiError, message = "圖片產生失敗，保留原圖或示意圖，仍可發布。") =>
        failAi(db, error, { source: "campaign-image", provider: provider.name, message, reasonFor: "admin" });
      const bytes = await provider.generate({ name, copy, brand: brand ?? null }, count).catch((error: unknown) => {
        if (error instanceof AiError) return fail(error);
        // 不記錄原始例外，網路錯誤可能包含網址，解析錯誤可能包含回應片段。
        if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
          return fail(new AiError("timeout", "等待圖片服務回應逾時"));
        }
        if (error instanceof TypeError) return fail(new AiError("connection", "無法連線到圖片服務"));
        if (error instanceof SyntaxError) return fail(new AiError("invalid-output", "圖片服務回應不是 JSON"));
        return fail(new AiError("unknown", "圖片服務發生未預期錯誤"));
      });
      if (bytes.length > MAX_GENERATED_IMAGE_BYTES) {
        fail(new AiError("invalid-output", "圖片超過 4 MB"),
          "產生的圖片超過 4 MB，無法儲存，可能已使用額度。已保留原圖或示意圖，仍可發布。");
      }
      if (!detectImageType(bytes)) fail(new AiError("invalid-output", "圖片格式不支援"));
      db.transaction(() => {
        check(id, count);
        const image = storeImage(db, bytes);
        db.prepare("UPDATE images SET generated_by = ? WHERE id = ?").run(provider.source, image);
        db.prepare("INSERT INTO campaign_image_choices VALUES (?, ?)").run(id, image);
        db.prepare("UPDATE campaigns SET generated_count = generated_count + 1 WHERE id = ?").run(id);
        logCampaignEvent(db, id, actor, "upload-image", provider.source + "產生候選圖片");
      })();
    } finally {
      pending.delete(id);
    }
  }

  const select = db.transaction((id: string, image: string, actor: string) => {
    editable(id);
    const choice = state(id).choices.find(x => x.id === image);
    if (!choice || pending.has(id)) throw new HttpError(409, "目前無法選用這張圖片。");
    const old = db.prepare("SELECT photo_image_id FROM campaigns WHERE id = ?").pluck().get(id);
    db.prepare("UPDATE campaigns SET photo_image_id = ?, updated_at = ? WHERE id = ?").run(image, wallClock(), id);
    db.prepare("DELETE FROM campaign_image_choices WHERE image_id = ?").run(image);
    db.prepare("DELETE FROM images WHERE id IN (SELECT image_id FROM campaign_image_choices WHERE campaign_id = ?)").run(id);
    if (old) db.prepare("DELETE FROM images WHERE id = ?").run(old);
    logCampaignEvent(db, id, actor, "upload-image", "選用活動圖片：" + choice.source);
  });
  return { state, generate, select };
}
