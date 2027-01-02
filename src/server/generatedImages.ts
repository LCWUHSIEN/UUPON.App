import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { detectImageType, GENERATION_LIMIT, imageCompositions, imageTheme, imageWarning, MAX_DRAWS, MAX_GENERATED_IMAGE_BYTES, MISSING_THEME_MESSAGE, UNCHECKED_IMAGE, type ImageGeneration } from "../shared/images";
import type { CampaignDraft } from "../shared/campaign";
import { canEdit } from "../shared/lifecycle";
import { imageCheckSchema, imageSceneSchema } from "../shared/schemas";
import { AiError, failAi, invalidOutput } from "./ai/failure";
import type { ImageCheckProvider, ImageProvider, ImageSceneProvider, ImageTheme, RejectedScene } from "./ai/image";
import { findCampaign, logCampaignEvent } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { storeImage } from "./images";
import { recordIssue } from "./operations";
import { wallClock } from "./settings";

/** 超過這個時間就不再重畫，免得整個請求超過主機的等待上限 */
const REDRAW_BEFORE_MS = 25_000;

/** 候選圖片屬於活動，或還沒建立草稿時的批次 */
const owners = {
  campaign: { table: "campaigns", choices: "campaign_image_choices", key: "campaign_id" },
  batch: { table: "image_batches", choices: "image_batch_choices", key: "batch_id" },
} as const;
interface Owner { kind: keyof typeof owners; id: string }
type Theme = Pick<CampaignDraft, "name" | "copy" | "brandId">;

export function campaignImages(db: Db, provider: ImageProvider, scenes?: ImageSceneProvider, checks?: ImageCheckProvider) {
  const pending = new Set<string>();
  function state({ kind, id }: Owner): ImageGeneration {
    const { table, choices, key } = owners[kind];
    const count = db.prepare(`SELECT generated_count FROM ${table} WHERE id = ?`).pluck().get(id) as number | undefined;
    if (count === undefined) throw new HttpError(404, kind === "batch" ? "產生的圖片已過期，請重新產生。" : "找不到活動");
    const source = kind === "batch" ? null : db.prepare("SELECT generated_by FROM campaigns JOIN images ON photo_image_id = images.id WHERE campaigns.id = ?")
      .pluck().get(id) as string | null | undefined;
    return {
      count,
      source: source ?? null,
      choices: db.prepare(`SELECT image_id AS id, '/api/images/' || image_id AS url, generated_by AS source, warning
        FROM ${choices} c JOIN images i ON i.id = c.image_id WHERE ${key} = ? ORDER BY c.rowid`).all(id) as ImageGeneration["choices"],
      notice: provider.notice,
    };
  }
  function editable(id: string) {
    const campaign = findCampaign(db, id);
    if (!canEdit(campaign.status)) throw new HttpError(409, "只有草稿和待審核的活動可以修改");
    return campaign;
  }
  function check(owner: Owner, expected: number) {
    if (owner.kind === "campaign") editable(owner.id);
    const { count } = state(owner);
    if (count >= GENERATION_LIMIT || count !== expected) throw new HttpError(409, "圖片數量已變更或已達上限，請重新整理。");
  }

  /** 輔助產圖的 AI 失敗時回傳 null，不擋下產圖；原因仍記錄下來 */
  async function assist<T>(name: string, schema: z.ZodType<T>, ask: () => Promise<unknown>): Promise<T | null> {
    try {
      const parsed = schema.safeParse(await ask());
      if (!parsed.success) throw invalidOutput(parsed.error);
      return parsed.data;
    } catch (error) {
      const known = error instanceof AiError ? error : new AiError("unknown", "產圖輔助發生未預期錯誤");
      recordIssue(db, { source: "campaign-image", reason: known.reason, provider: name, detail: known.message });
      return null;
    }
  }

  async function describe(theme: ImageTheme, index: number, rejected: RejectedScene | null): Promise<string | null> {
    if (!scenes || !provider.usesScene) return null;
    const answer = await assist(scenes.name, imageSceneSchema, () => scenes.describe(theme, imageCompositions[index].framing, rejected));
    return answer?.scene ?? null;
  }

  /** 圖片的問題；無法檢查時是 null。沒有接檢查或格式不支援時不檢查，格式由呼叫端擋下。 */
  async function inspect(data: Uint8Array, scene: string | null): Promise<string[] | null> {
    const mimeType = detectImageType(data);
    if (!checks || !provider.usesScene || !mimeType) return [];
    const answer = await assist(checks.name, imageCheckSchema, () => checks.check({ data, mimeType }, scene));
    return answer?.problems ?? null;
  }

  /**
   * 畫一張圖。檢查發現畫錯，或被內容檢查擋下（最多一次）時，換一個描述重畫。
   * 次數用完、時間太久或寫不出新描述時，交出問題最少的一張並附上提示；一張都沒有才算失敗。
   */
  async function draw(theme: ImageTheme, index: number): Promise<{ bytes: Uint8Array; warning: string | null }> {
    const started = performance.now();
    let best: { bytes: Uint8Array; problems: string[] } | null = null;
    let rejected: RejectedScene | null = null;
    let blocked: AiError | null = null;
    for (let n = 0; n < MAX_DRAWS && performance.now() - started < REDRAW_BEFORE_MS; n++) {
      const scene = await describe(theme, index, rejected);
      if (rejected && scene === null) break;
      let bytes: Uint8Array;
      try {
        bytes = await provider.generate({ ...theme, scene }, index);
      } catch (error) {
        if (best) break;
        if (blocked || !(error instanceof AiError) || error.reason !== "blocked") throw error;
        blocked = error;
        rejected = { scene, problems: [] };
        continue;
      }
      const problems = await inspect(bytes, scene);
      if (!problems) return { bytes, warning: UNCHECKED_IMAGE };
      if (!best || problems.length < best.problems.length) best = { bytes, problems };
      if (problems.length === 0) break;
      rejected = { scene, problems };
    }
    if (!best) throw blocked ?? new AiError("timeout", "等待圖片服務回應逾時");
    return { bytes: best.bytes, warning: imageWarning(best.problems) };
  }

  async function generate(owner: Owner, count: number, { name, copy, brandId }: Theme, actor: string) {
    const { id } = owner;
    check(owner, count);
    if (!imageTheme({ name, copy })) throw new HttpError(422, MISSING_THEME_MESSAGE);
    if (pending.has(id)) throw new HttpError(409, "圖片產生中，請稍候。");
    const brand = db.prepare("SELECT c.name AS category, b.description FROM brands b JOIN categories c ON c.id = b.category_id WHERE b.id = ?")
      .get(brandId) as { category: string; description: string } | undefined;
    pending.add(id);
    try {
      const fail = (error: AiError, message = "圖片產生失敗，保留原圖或示意圖，仍可發布。") =>
        failAi(db, error, { source: "campaign-image", provider: provider.name, message, reasonFor: "admin" });
      const { bytes, warning } = await draw({ name, copy, brand: brand ?? null }, count).catch((error: unknown) => {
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
        check(owner, count);
        const { table, choices, key } = owners[owner.kind];
        const image = storeImage(db, bytes);
        db.prepare("UPDATE images SET generated_by = ? WHERE id = ?").run(provider.source, image);
        db.prepare(`INSERT INTO ${choices} (${key}, image_id, warning) VALUES (?, ?, ?)`).run(id, image, warning);
        db.prepare(`UPDATE ${table} SET generated_count = generated_count + 1 WHERE id = ?`).run(id);
        if (owner.kind === "campaign") logCampaignEvent(db, id, actor, "upload-image", provider.source + "產生候選圖片");
      })();
    } finally {
      pending.delete(id);
    }
  }

  /** 替活動產生一張。theme 是畫面上還沒儲存的內容，省略時用已儲存的內容；不會儲存活動。 */
  const generateForCampaign = (id: string, count: number, theme: Theme | undefined, actor: string) =>
    generate({ kind: "campaign", id }, count, theme ?? editable(id), actor);

  /** 還沒建立草稿時產生一張，先放在批次裡；batchId 是 null 時開始新的一批 */
  async function generateForBatch(batchId: string | null, count: number, theme: Theme, actor: string) {
    const id = batchId ?? randomUUID();
    if (!batchId) {
      if (!imageTheme(theme)) throw new HttpError(422, MISSING_THEME_MESSAGE);
      db.transaction(() => {
        const now = wallClock();
        const expired = "SELECT id FROM image_batches WHERE datetime(created_at) < datetime(?, '-1 day')";
        db.prepare(`DELETE FROM images WHERE id IN (SELECT image_id FROM image_batch_choices WHERE batch_id IN (${expired}))`).run(now);
        db.prepare(`DELETE FROM image_batches WHERE id IN (${expired})`).run(now);
        db.prepare("INSERT INTO image_batches (id, created_at) VALUES (?, ?)").run(id, now);
      })();
    }
    await generate({ kind: "batch", id }, count, theme, actor);
    return { id, generation: state({ kind: "batch", id }) };
  }

  /** 建立草稿時，把批次的候選圖片與已用張數移到活動；有選用時同時選用 */
  const adopt = db.transaction((campaignId: string, batchId: string, imageId: string | null, actor: string) => {
    const moved = db.prepare("SELECT generated_count FROM image_batches WHERE id = ?").pluck().get(batchId) as number | undefined;
    if (moved === undefined || pending.has(batchId)) {
      throw new HttpError(409, pending.has(batchId) ? "圖片產生中，請稍候再建立草稿。" : "產生的圖片已過期，請移除後再建立草稿。");
    }
    db.prepare("INSERT INTO campaign_image_choices (campaign_id, image_id, warning) SELECT ?, image_id, warning FROM image_batch_choices WHERE batch_id = ? ORDER BY rowid")
      .run(campaignId, batchId);
    db.prepare("UPDATE campaigns SET generated_count = ? WHERE id = ?").run(moved, campaignId);
    db.prepare("DELETE FROM image_batches WHERE id = ?").run(batchId);
    if (imageId) select(campaignId, imageId, actor);
  });

  const select = db.transaction((id: string, image: string, actor: string) => {
    editable(id);
    const choice = state({ kind: "campaign", id }).choices.find(x => x.id === image);
    if (!choice || pending.has(id)) throw new HttpError(409, "目前無法選用這張圖片。");
    const old = db.prepare("SELECT photo_image_id FROM campaigns WHERE id = ?").pluck().get(id);
    db.prepare("UPDATE campaigns SET photo_image_id = ?, updated_at = ? WHERE id = ?").run(image, wallClock(), id);
    db.prepare("DELETE FROM campaign_image_choices WHERE image_id = ?").run(image);
    db.prepare("DELETE FROM images WHERE id IN (SELECT image_id FROM campaign_image_choices WHERE campaign_id = ?)").run(id);
    if (old) db.prepare("DELETE FROM images WHERE id = ?").run(old);
    logCampaignEvent(db, id, actor, "upload-image", "選用活動圖片：" + choice.source);
  });
  return { state: (id: string) => state({ kind: "campaign", id }), generateForCampaign, generateForBatch, adopt, select };
}
