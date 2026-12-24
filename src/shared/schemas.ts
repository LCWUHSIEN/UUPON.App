import { z } from "zod";
import { GIFT_MESSAGE_MAX } from "./gift";
import { placements } from "./campaign";
import { detectImageType, MAX_IMAGE_BYTES } from "./images";
import { DEFAULT_LOCATION_ID, DEFAULT_RADIUS_KM, radiusOptions, testLocations, type TestLocationId } from "./search";
import { operationGroupIds } from "./operation-log";
import { roleIds } from "./roles";
import { opinionKinds } from "./survey-summary";
import { MAX_SURVEY_QUESTIONS } from "./templates";

export const surveySubmissionSchema = z.strictObject({
  answers: z.array(z.strictObject({
    questionIndex: z.number().int().min(0).max(MAX_SURVEY_QUESTIONS - 1),
    // 選擇題填 optionId，開放式題目填 text。這裡只擋明顯過大的輸入；題型與字數上限（SURVEY_TEXT_MAX）
    // 由任務模板檢查，未通過會留下「未通過」的驗證紀錄並回傳友善的訊息。
    optionId: z.string().trim().min(1).max(32).optional(),
    text: z.string().max(1000).optional(),
  })).max(MAX_SURVEY_QUESTIONS),
});

export const redemptionRequestSchema = z.strictObject({
  itemId: z.string().min(1).max(128),
  requestId: z.uuid(),
  expectedPoints: z.number().int().positive(),
});

/** 送給好友時附上的祝福，可以留空 */
export const giftSchema = z.strictObject({ message: z.string().trim().max(GIFT_MESSAGE_MAX).default("") });

export const ticketUseSchema = z.strictObject({
  storeId: z.string().min(1).max(128),
});

const optionalText = z.string().trim().nullable().transform((v) => (v === "" ? null : v));
const optionalInt = z.number().int().nullable();

/** 活動草稿的輸入格式。欄位可以留空，必要欄位留到審核時才檢查。 */
export const campaignDraftSchema = z.object({
  name: z.string().default(""),
  brandId: optionalText.default(null),
  storeIds: z.array(z.string()).default([]),
  templateId: optionalText.default(null),
  templateFields: z.record(z.string(), z.unknown()).default({}),
  copy: z.string().default(""),
  startDate: optionalText.pipe(z.iso.date().nullable()).default(null),
  endDate: optionalText.pipe(z.iso.date().nullable()).default(null),
  reward: optionalInt.default(null),
  quota: optionalInt.default(null),
  budget: optionalInt.default(null),
  placement: z.enum(Object.keys(placements) as [keyof typeof placements]).nullable().default(null),
});

export const actorSchema = z.string().trim().min(1, "請填寫操作者名稱");

export const roleSchema = z.enum(roleIds, { error: "不存在的角色" });

export const displayTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "格式為 YYYY-MM-DDTHH:MM");

const hoursOfDay = z
  .object({ open: z.string().regex(/^\d{2}:\d{2}$/), close: z.string().regex(/^\d{2}:\d{2}$/) })
  .refine((h) => h.close > h.open, "打烊時間必須晚於開店時間（首版不支援跨夜營業）")
  .nullable();

/** 上傳的圖片內容 */
export const imageUploadSchema = z.instanceof(Uint8Array)
  .refine((bytes) => bytes.byteLength <= MAX_IMAGE_BYTES, { error: "圖片太大，上限是 1 MB", abort: true })
  .refine((bytes) => detectImageType(bytes) !== null, "圖片格式只接受 JPG、PNG 或 WebP");

export const brandSchema = z.object({
  name: z.string().trim().min(1, "請填寫品牌名稱"),
  categoryId: z.string().min(1, "請選擇品牌類別"),
  description: z.string().default(""),
});

export const productSchema = z.object({
  brandId: z.string().min(1, "請選擇品牌"),
  name: z.string().trim().min(1, "請填寫名稱"),
  description: z.string().default(""),
});

export const audienceSchema = z.object({
  name: z.string().trim().min(1, "請填寫名稱"),
  description: z.string().default(""),
});

export const storeSchema = z.object({
  brandId: z.string().min(1, "請選擇品牌"),
  name: z.string().trim().min(1, "請填寫門市名稱"),
  address: z.string().trim().min(1, "請填寫地址"),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  hours: z.array(hoursOfDay).length(7, "需要 7 天的營業時間"),
});

export const purchaseSubmissionSchema = z.strictObject({
  transactionId: z.string().trim().min(1, "請選擇模擬 POS 交易").max(100),
});

const locationIds = testLocations.map((l) => l.id) as [TestLocationId, ...TestLocationId[]];

export const searchQuerySchema = z.object({
  q: z.string().trim().max(100, "關鍵字最多 100 個字").default(""),
  location: z.enum(locationIds, { error: "不存在的測試位置" }).default(DEFAULT_LOCATION_ID),
  radius: z.coerce.number()
    .refine((r) => (radiusOptions as readonly number[]).includes(r), "不支援的搜尋範圍")
    .default(DEFAULT_RADIUS_KM),
});

/** AI 搜尋：以問句取代關鍵字，其餘條件與關鍵字搜尋相同 */
export const aiSearchQuerySchema = searchQuerySchema.omit({ q: true }).extend({
  question: z.string().trim().min(1, "請輸入問句").max(200, "問句最多 200 個字"),
});

/** 附近可兌換：位置是測試位置，或會員手機的座標（只用來算這一次的距離，不保存） */
export const nearbySchema = z.strictObject({
  location: z.union([
    z.enum(locationIds),
    z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  ], { error: "不支援的位置" }).default(DEFAULT_LOCATION_ID),
  mode: z.enum(["ai", "keyword"]).default("keyword"),
  text: z.string().trim().max(200, "最多 200 個字").default(""),
}).refine(({ mode, text }) => mode !== "ai" || text !== "", { error: "請輸入問句", path: ["text"] });

/** 問卷原文的頁碼；省略時回傳全部 */
export const responsePageSchema = z.object({ page: z.coerce.number().int().min(1).optional() });

/** 操作紀錄與系統問題的頁碼與篩選 */
export const logPageSchema = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const operationQuerySchema = logPageSchema.extend({
  group: z.enum(operationGroupIds, { error: "不支援的篩選" }).optional(),
});

/** AI 輸出的搜尋條件；不符合這個格式就視為 AI 失敗 */
export const searchIntentSchema = z.strictObject({
  category: z.string().trim().min(1).max(20).nullable(),
  keywords: z.array(z.string().trim().min(1).max(30)).max(5),
});

/** 會員選擇的興趣（品牌類別） */
export const interestsSchema = z.object({
  categoryIds: z.array(z.string().min(1)).max(10, "最多選 10 個興趣"),
});

/** AI 輸出的問卷摘要；不符合這個格式就視為 AI 失敗。引用的回覆另由 acceptSummary 檢查 */
export const surveySummarySchema = z.strictObject({
  points: z.array(z.strictObject({
    title: z.string().trim().min(1).max(60),
    kind: z.enum(opinionKinds),
    responseIds: z.array(z.string().min(1)).max(200),
  })).max(10),
});

/** 點鑽人員給 AI 的活動需求 */
export const campaignBriefSchema = z.strictObject({
  actor: actorSchema,
  brandId: z.string().trim().min(1, "請選擇品牌"),
  audienceId: z.string().trim().min(1).nullable().default(null),
  goal: z.string().trim().min(1, "請填寫行銷目標").max(200, "行銷目標最多 200 字"),
  startDate: z.iso.date("請填寫開始日（YYYY-MM-DD）"),
  endDate: z.iso.date("請填寫結束日（YYYY-MM-DD）"),
  budget: z.number("請填寫預算").int("預算必須是整數").min(1, "預算至少 1 點"),
  templateId: z.string().trim().min(1, "請選擇任務模板"),
  constraints: z.string().trim().max(300, "限制最多 300 字").default(""),
  /** 通過相同審核規則後由系統自動核准並發布 */
  autoPublish: z.boolean().default(false),
});

/** AI 回傳的活動草稿提案；品牌、期間、預算與模板由需求決定，AI 不能更動 */
export const aiDraftProposalSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  copy: z.string().trim().min(1).max(300),
  storeIds: z.array(z.string().min(1)).min(1).max(50),
  templateFields: z.record(z.string(), z.unknown()),
  // 數值合不合理交給審核規則判斷（列出違規供修正），這裡只檢查格式
  reward: z.number().int().min(0),
  quota: z.number().int().min(0),
  placement: z.enum(Object.keys(placements) as [keyof typeof placements]),
});
