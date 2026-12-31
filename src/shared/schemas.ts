import { searchKinds } from "./smart-search";
import { planFieldIds } from "./campaign-plan";
import { z } from "zod";
import { ASSISTANT_HISTORY_TURNS, assistantTools } from "./assistant";
import { BRAND_VOICE_MAX } from "./brand";
import { GIFT_MESSAGE_MAX } from "./gift";
import { CANDIDATE_COUNT, COPY_LIMIT_MAX, COPY_LIMIT_MIN, copyStyleIds, KEYWORDS_MAX } from "./campaign-candidates";
import { GIVEAWAY_NAME_MAX, GIVEAWAY_PICKUP_MAX, giveawayOrNull } from "./giveaway";
import { placements } from "./campaign";
import { detectImageType, MAX_IMAGE_BYTES } from "./images";
import { DEFAULT_LOCATION_ID, DEFAULT_RADIUS_KM, radiusOptions, testLocations, type TestLocationId } from "./search";
import { operationGroupIds } from "./operation-log";
import { opinionKinds, opinionTopics, TITLE_MAX } from "./survey-summary";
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

const giveawaySchema = z.object({
  name: z.string().trim().max(GIVEAWAY_NAME_MAX, `贈品名稱最多 ${GIVEAWAY_NAME_MAX} 字`).default(""),
  quantity: optionalInt.default(null),
  pickup: z.string().trim().max(GIVEAWAY_PICKUP_MAX, `領取方式最多 ${GIVEAWAY_PICKUP_MAX} 字`).default(""),
}).transform(giveawayOrNull);

/** 舊的版位代碼（首頁精選、為你推薦）一律拒絕，並說明現在能選什麼 */
const placementSchema = z.enum(Object.keys(placements) as [keyof typeof placements],
  { error: `版位只能選「${Object.values(placements).join("」、「")}」或不指定；「首頁精選」已經移除` });

/** 活動草稿的輸入格式。欄位可以留空，必要欄位留到審核時才檢查。 */
export const campaignDraftSchema = z.object({
  name: z.string().default(""),
  brandId: optionalText.default(null),
  storeIds: z.array(z.string()).default([]),
  templateId: optionalText.default(null),
  templateFields: z.record(z.string(), z.unknown()).default({}),
  copy: z.string().default(""),
  publishDate: optionalText.pipe(z.iso.date().nullable()).default(null),
  startDate: optionalText.pipe(z.iso.date().nullable()).default(null),
  endDate: optionalText.pipe(z.iso.date().nullable()).default(null),
  reward: optionalInt.default(null),
  quota: optionalInt.default(null),
  budget: optionalInt.default(null),
  placement: placementSchema.nullable().default(null),
  giveaway: giveawaySchema.nullable().default(null),
});

/** 手機鍵盤常自動把第一個字改成大寫，帳號不分大小寫 */
export const loginSchema = z.object({
  account: z.string("請填寫帳號").trim().toLowerCase().max(100, "帳號或密碼不正確"),
  password: z.string("請填寫密碼").max(200, "帳號或密碼不正確"),
});


export const displayTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "格式為 YYYY-MM-DDTHH:MM");

const hoursOfDay = z
  .object({ open: z.string().regex(/^\d{2}:\d{2}$/), close: z.string().regex(/^\d{2}:\d{2}$/) })
  .refine((h) => h.close > h.open, "打烊時間必須晚於開店時間（首版不支援跨夜營業）")
  .nullable();

/** 上傳的圖片內容 */
export const imageUploadSchema = z.instanceof(Uint8Array)
  .refine((bytes) => bytes.byteLength <= MAX_IMAGE_BYTES, { error: "圖片太大，上限是 1 MB", abort: true })
  .refine((bytes) => detectImageType(bytes) !== null, "圖片格式只接受 JPG、PNG 或 WebP");

/** 圖片與草稿一起送出，省略保留原圖，null 移除。 */
export const campaignWriteSchema = z.object({
  draft: campaignDraftSchema,
  photo: z.string().max(4 * Math.ceil(MAX_IMAGE_BYTES / 3), { error: "圖片太大，上限是 1 MB", abort: true })
    .transform((value, ctx) => {
      try {
        return Uint8Array.from(atob(value), c => c.charCodeAt(0));
      } catch {
        ctx.addIssue({ code: "custom", message: "圖片編碼錯誤" });
        return z.NEVER;
      }
    }).pipe(imageUploadSchema).nullable().optional(),
});

export const campaignCreateSchema = campaignWriteSchema.extend({ copyFrom: z.string().min(1).optional() });

export const brandSchema = z.object({
  name: z.string().trim().min(1, "請填寫品牌名稱"),
  categoryId: z.string().min(1, "請選擇品牌類別"),
  description: z.string().default(""),
  voice: z.string().trim().max(BRAND_VOICE_MAX, `品牌語氣最多 ${BRAND_VOICE_MAX} 字`).default(""),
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

export const ticketTaskSubmissionSchema = z.strictObject({
  recordId: z.string().trim().min(1, "請選擇票券紀錄").max(100),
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

/** 智慧搜尋：任務、商品與品牌的關鍵字 */
export const smartSearchQuerySchema = z.object({
  q: z.string({ error: "請輸入關鍵字" }).trim().min(1, "請輸入關鍵字").max(100, "關鍵字最多 100 個字"),
});

const pointsLimitSchema = z.number().int().min(0).max(100_000).nullable();

/** 智慧搜尋的 AI 輸出；不符合這個格式就視為 AI 失敗 */
export const smartSearchConditionSchema = z.strictObject({
  kinds: z.array(z.enum(searchKinds)).max(3),
  isSurvey: z.boolean().nullable(),
  brand: z.string().trim().min(1).max(50).nullable(),
  category: z.string().trim().min(1).max(20).nullable(),
  keywords: z.array(z.string().trim().min(1).max(30)).max(5),
  minPoints: pointsLimitSchema,
  maxPoints: pointsLimitSchema,
  needsCalculation: z.boolean(),
});

/** 智慧搜尋的一句話；condition 是畫面帶回的先前條件，有帶時不再呼叫 AI */
export const smartSearchAiSchema = z.strictObject({
  ...smartSearchQuerySchema.shape,
  condition: smartSearchConditionSchema.optional(),
});

/** AI 搜尋：以問句取代關鍵字，其餘條件與關鍵字搜尋相同 */
export const aiSearchQuerySchema = searchQuerySchema.omit({ q: true }).extend({
  question: z.string().trim().min(1, "請輸入問句").max(200, "問句最多 200 個字"),
});

/** 測試位置，或會員手機的座標（只用來算這一次的距離，不保存） */
const memberLocationSchema = z.union([
  z.enum(locationIds),
  z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
], { error: "不支援的位置" }).default(DEFAULT_LOCATION_ID);

/** 附近可兌換：text 是關鍵字，省略時列出全部 */
export const nearbySchema = z.strictObject({
  location: memberLocationSchema,
  text: z.string().trim().max(200, "最多 200 個字").default(""),
});

const comboLinesSchema = z.array(z.strictObject({
  itemId: z.string().min(1).max(100), quantity: z.number().int().min(1).max(99),
})).min(1).max(6);

/** 問兌換助理：問題與最近幾輪對話 */
export const assistantQuestionSchema = z.strictObject({
  location: memberLocationSchema,
  question: z.string().trim().min(1, "請輸入問題").max(200, "最多 200 個字"),
  history: z.array(z.strictObject({
    question: z.string().max(200), reply: z.string().max(1000),
    itemIds: z.array(z.string().max(100)).max(12), combos: z.array(comboLinesSchema).max(6),
  })).max(ASSISTANT_HISTORY_TURNS).default([]),
});

/** 兌換助理每一步的 AI 輸出：使用工具、反問或回答。不符合這個格式就要求修正，修正不了視為 AI 失敗 */
const visitTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null);

export const assistantStepSchema = z.strictObject({
  // 放在最前面：模型依欄位順序輸出，先拆解需求再決定動作
  request: z.strictObject({
    goal: z.string().max(200).describe("會員想達成什麼，一句話"),
    wants: z.array(z.string().max(100)).max(8).default([]).describe("想要的每一樣東西或每一份，分開寫"),
    people: z.number().int().min(1).nullable().default(null).describe("人數；沒說就 null"),
    at: visitTimeSchema.describe("要去的時間，YYYY-MM-DDTHH:MM；沒說就 null"),
    place: z.string().max(100).nullable().default(null).describe("要去的地區或門市；沒說就 null"),
    reservePoints: z.number().int().min(0).nullable().default(null).describe("要保留幾點；沒說就 null"),
    sameStore: z.boolean().default(false).describe("是否要求同一家店領齊"),
    others: z.array(z.string().max(100)).max(8).default([]).describe("其他條件，例如口味、預算、送禮對象"),
  }).nullable().default(null).describe("把會員的提問依語意拆成條件，包含前幾輪仍適用的條件"),
  action: z.enum(["tools", "ask", "answer"]),
  toolCalls: z.array(z.strictObject({
    tool: z.enum(assistantTools),
    area: z.enum(["current", ...locationIds]).default("current"),
    category: z.string().max(20).nullable().default(null),
    keywords: z.array(z.string().trim().min(1).max(30)).max(5).default([]),
    maxPoints: z.number().int().min(0).nullable().default(null),
    maxKm: z.number().positive().nullable().default(null),
    at: visitTimeSchema,
    combos: z.array(z.strictObject({ lines: comboLinesSchema })).max(6).default([]),
    reservePoints: z.number().int().min(0).default(0),
  })).max(5).default([]),
  message: z.string().trim().max(800).default(""),
  cards: z.array(z.strictObject({ itemId: z.string().max(100), storeId: z.string().max(100) })).max(12).default([])
    .describe("顯示給會員兌換的品項卡片。會員問有哪些可以換時，列出所有點數足夠的品項，不要只列最近的"),
  comboIds: z.array(z.string().max(20)).max(6).default([]).describe("推薦的組合；message 建議一次換好幾份或好幾項時一定要填"),
});

/** 問卷原文的頁碼；省略時回傳全部 */
export const responsePageSchema = z.object({ page: z.coerce.number().int().min(1).optional() });

/** 操作紀錄與系統問題的頁碼與篩選 */
export const logPageSchema = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const operationQuerySchema = logPageSchema.extend({
  group: z.enum(operationGroupIds, { error: "不支援的篩選" }).optional(),
  actor: z.string().optional(),
  from: z.iso.date("日期的格式為 YYYY-MM-DD").optional(),
  to: z.iso.date("日期的格式為 YYYY-MM-DD").optional(),
}).refine(({ from, to }) => !from || !to || from <= to, "開始日期不能晚於結束日期");

/** AI 輸出的搜尋條件；不符合這個格式就視為 AI 失敗 */
export const searchIntentSchema = z.strictObject({
  category: z.string().trim().min(1).max(20).nullable(),
  keywords: z.array(z.string().trim().min(1).max(30)).max(5),
});

/** 會員選擇的興趣（品牌類別） */
export const interestsSchema = z.object({
  categoryIds: z.array(z.string().min(1)).max(10, "最多選 10 個興趣"),
});

export const readNotificationsSchema = z.strictObject({
  keys: z.array(z.string().min(1).max(200)).max(100),
});

/** AI 輸出的問卷摘要；不符合這個格式就視為 AI 失敗。引用的回覆另由 acceptSummary 檢查 */
export const surveySummarySchema = z.strictObject({
  points: z.array(z.strictObject({
    title: z.string().trim().min(1).max(TITLE_MAX),
    kind: z.enum(opinionKinds),
    responseIds: z.array(z.string().min(1)).max(200),
  })).max(opinionTopics.length * 2),
});

/** AI 從問卷回覆拆出的意見；片段是否真的在原文裡由 groupOpinions 檢查 */
export const surveyOpinionsSchema = z.strictObject({
  opinions: z.array(z.strictObject({
    responseId: z.string().min(1),
    quote: z.string().min(1),
    topic: z.enum(opinionTopics),
    kind: z.enum(opinionKinds),
  })),
});

/** AI 替每組意見寫的標題；group 是組別的序號 */
export const surveyTitlesSchema = z.strictObject({
  titles: z.array(z.strictObject({ group: z.number().int(), title: z.string() })),
});

const copyLimitMessage = `文案字數請填 ${COPY_LIMIT_MIN} 到 ${COPY_LIMIT_MAX} 的整數`;
/** 點鑽人員給 AI 的活動需求 */
export const campaignBriefSchema = z.strictObject({
  brandId: z.string().trim().min(1, "請選擇品牌"),
  audienceId: z.string().trim().min(1).nullable().default(null),
  keywords: z.string().trim().min(1, "請填寫關鍵字").max(KEYWORDS_MAX, `關鍵字最多 ${KEYWORDS_MAX} 字`),
  /** 沒有填寫時，發布日就是開始日 */
  publishDate: z.iso.date("發布日的格式為 YYYY-MM-DD").nullable().default(null),
  startDate: z.iso.date("請填寫開始日（YYYY-MM-DD）"),
  endDate: z.iso.date("請填寫結束日（YYYY-MM-DD）"),
  budget: z.number("請填寫預算").int("預算必須是整數").min(1, "預算至少 1 點"),
  templateId: z.string().trim().min(1, "請選擇任務模板"),
  constraints: z.string().trim().max(300, "限制最多 300 字").default(""),
  /** null 表示由 AI 建議 */
  reward: z.number().int("會員回饋點數必須是整數").min(1, "會員回饋點數至少 1 點").nullable().default(null),
  /** null 表示沒有贈品，AI 不能自己加 */
  giveaway: giveawaySchema.nullable().default(null),
  copyLimit: z.number(copyLimitMessage).int(copyLimitMessage).min(COPY_LIMIT_MIN, copyLimitMessage).max(COPY_LIMIT_MAX, copyLimitMessage).default(COPY_LIMIT_MAX),
  /** null 表示由 AI 建議 */
  copyStyle: z.enum(copyStyleIds).nullable().default(null),
  /** 通過相同審核規則後由系統自動核准並發布 */
  autoPublish: z.boolean().default(false),
});

const candidateText = {
  angle: z.string().trim().min(1).max(40),
  // 標題與文案超過字數時由 reviewCandidates 檢查，請 AI 修正一次；這裡只擋明顯不合理的長度
  name: z.string().trim().min(1).max(500),
  copy: z.string().trim().min(1).max(2000),
};

/** AI 回傳的一個活動方案；品牌、期間、預算、模板與贈品由需求決定，AI 不能更動 */
export const aiCandidateSchema = z.strictObject({
  ...candidateText,
  copyStyle: z.enum(copyStyleIds),
  storeIds: z.array(z.string().min(1)).min(1).max(50),
  // 數值合不合理交給審核規則判斷（列出違規供修正），這裡只檢查格式
  reward: z.number().int().min(0),
  quota: z.number().int().min(0),
  placement: placementSchema.nullable(),
});
export const aiCandidatesSchema = z.strictObject({ candidates: z.array(aiCandidateSchema).min(1).max(CANDIDATE_COUNT) });

/** 「換一個版本」：kept 是保留的方案，replaced 是要換掉的那一個 */
export const candidateReplacementSchema = z.strictObject({
  brief: campaignBriefSchema, kept: z.array(z.object(candidateText)).max(CANDIDATE_COUNT - 1), replaced: z.object(candidateText),
});
/** 建立選中的方案；畫面會附上顯示用的欄位，這裡略過 */
export const candidateCampaignsSchema = z.strictObject({
  brief: campaignBriefSchema,
  candidates: z.array(z.object(aiCandidateSchema.shape)).min(1, "請至少選一個方案").max(CANDIDATE_COUNT),
});

/** AI 從文件讀出的一個活動。evidence 是每個欄位的依據，由 completeProposal 核對 */
export const aiPlannedCampaignSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  copy: z.string().trim().min(1).max(300),
  brandId: z.string().nullable(),
  storeIds: z.array(z.string()).max(50),
  templateId: z.string().nullable(),
  templateFields: z.array(z.strictObject({ key: z.string(), values: z.array(z.string().max(300)).max(20) })).max(10),
  publishDate: z.iso.date().nullable(),
  startDate: z.iso.date().nullable(),
  endDate: z.iso.date().nullable(),
  reward: z.number().int().min(0).nullable(),
  quota: z.number().int().min(0).nullable(),
  budget: z.number().int().min(0).nullable(),
  placement: placementSchema.nullable(),
  evidence: z.array(z.strictObject({
    field: z.enum(planFieldIds),
    origin: z.enum(["document", "note", "ai"]),
    quote: z.string().max(1000).nullable(),
    reason: z.string().max(1000).nullable(),
  })).max(30),
});

export const MAX_PLANNED_CAMPAIGNS = 10;
/** AI 從文件讀出的整批活動；不符合這個格式就視為 AI 失敗 */
export const aiCampaignPlanSchema = z.strictObject({
  campaigns: z.array(aiPlannedCampaignSchema).max(MAX_PLANNED_CAMPAIGNS),
  /** 文件裡有、但現有任務模板做不到的活動 */
  skipped: z.array(z.strictObject({ title: z.string().trim().min(1).max(100), reason: z.string().trim().min(1).max(300) })).max(20),
});

/** 從文件產生活動的表單欄位（檔案另外檢查） */
export const campaignPlanFormSchema = z.object({
  note: z.string().trim().max(1000, "補充說明最多 1000 字").default(""),
  autoPublish: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
});
