import { bodyLimit } from "hono/body-limit";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { placements } from "../shared/campaign";
import { campaignActions } from "../shared/lifecycle";
import {
  actorSchema,
  audienceSchema,
  brandSchema,
  campaignBriefSchema,
  campaignDraftSchema,
  displayTimeSchema,
  imageUploadSchema,
  logPageSchema,
  operationQuerySchema,
  productSchema,
  purchaseSubmissionSchema,
  aiFailureSchema,
  aiSearchQuerySchema,
  interestsSchema,
  redemptionRequestSchema,
  nearbySchema,
  responsePageSchema,
  searchQuerySchema,
  storeSchema,
  ticketUseSchema,
  surveySubmissionSchema,
} from "../shared/schemas";
import { describeChanges } from "../shared/operation-log";
import { radiusOptions, testLocations } from "../shared/search";
import { getTaskTemplate, taskTemplates } from "../shared/templates";
import {
  campaignLog,
  createCampaign,
  findCampaign,
  listCampaigns,
  performAction,
  reviewStored,
  updateCampaign,
  withDisplayStatus,
} from "./campaigns";
import { createCatalog } from "./catalog";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { imageSlots, readImage, replaceImage } from "./images";
import { MAX_IMAGE_BYTES } from "../shared/images";
import { DEMO_MEMBER_ID } from "./members";
import { brandDirectory, brandPage, memberCompletedTasks, memberHome, storePage } from "./member";
import { listIssues, listOperations, logOperation, recordIssue } from "./operations";
import { memberPoints, pointBalance } from "./points";
import { submitPurchase } from "./purchases";
import {
  adminRedemptions, memberRedemptionItem, memberTickets, redeemItem, popularRedemptionItems, redemptionItems, storeOptions, useTicket,
} from "./redemptions";
import { ruleBasedSearchIntent, type SearchIntentProvider } from "./ai/search-intent";
import { ruleBasedCampaignDraft, type CampaignDraftProvider } from "./ai/campaign-draft";
import { generateCampaignDraft } from "./campaign-draft";
import { keywordSurveySummary, type SurveySummaryProvider } from "./ai/survey-summary";
import { memberInterests, memberRecommendations, setMemberInterests } from "./recommendations";
import { summarizeSurvey, surveyResponseCounts, surveyResponses, type SummaryCache } from "./survey-summary";
import { memberAiSearch, memberNearby, memberSearch } from "./search";
import { getAiFailure, getDisplayTime, setAiFailure, setDisplayTime } from "./settings";
import { campaignParticipation, campaignTaskRecords, memberTask, submitSurvey } from "./tasks";

const campaignWriteSchema = z.object({ actor: actorSchema, draft: campaignDraftSchema });
const actionSchema = z.object({
  actor: actorSchema,
  action: z.enum(campaignActions),
  reason: z.string().optional(),
});

/** 以 schema 驗證資料，不通過時丟出 422 */
function validate<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(422, result.error.issues.map((i) => i.message).join("；"));
  }
  return result.data;
}

async function parse<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  return validate(schema, await c.req.json().catch(() => undefined));
}

/**
 * 操作者名稱放在 x-operator 標頭（URI 編碼，因為標頭不能放中文），圖片上傳的請求內容是檔案，不能放在內容裡。
 * 首版沒有登入，名稱由畫面提供，無法證明是本人。
 */
function operator(c: Context): string {
  const header = c.req.header("x-operator");
  if (header === undefined) return "（未提供操作者）";
  let name: string;
  try {
    name = decodeURIComponent(header);
  } catch {
    throw new HttpError(422, "操作者名稱的格式不正確");
  }
  return validate(actorSchema, name);
}

export interface AppOptions {
  /** 折抵搜尋的 AI；預設為規則對照的模擬 AI */
  searchIntent?: SearchIntentProvider;
  /** 問卷摘要的 AI；預設為關鍵字對照的模擬 AI */
  surveySummary?: SurveySummaryProvider;
  /** AI 產生活動草稿；預設為規則對照的模擬 AI */
  campaignDraft?: CampaignDraftProvider;
}

export function createApp(db: Db, memberId = DEMO_MEMBER_ID, options: AppOptions = {}) {
  const searchIntent = options.searchIntent ?? ruleBasedSearchIntent;
  const surveySummary = options.surveySummary ?? keywordSurveySummary;
  const summaryCache: SummaryCache = new Map();
  const draftProvider = options.campaignDraft ?? ruleBasedCampaignDraft;
  const app = new Hono().basePath("/api");
  const catalog = createCatalog(db);

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message, violations: err.violations }, err.status);
    }
    console.error(err);
    recordIssue(db, { source: "server", reason: "server-error", detail: `${c.req.method} ${c.req.path}：${err.name}: ${err.message}` });
    return c.json({ error: "伺服器發生錯誤" }, 500);
  });

  // 共用設定
  const changeSetting = (actor: string, id: string, label: string, before: string, after: string, write: () => void) =>
    db.transaction(() => {
      write();
      if (before !== after) logOperation(db, actor, "edit", { kind: "setting", id, name: label }, describeChanges([{ label, before, after }]));
    })();
  app.get("/settings", (c) => c.json({ displayTime: getDisplayTime(db), aiFailure: getAiFailure(db) }));
  app.put("/settings/ai-failure", async (c) => {
    const { enabled } = await parse(c, aiFailureSchema);
    const show = (on: boolean) => (on ? "開啟" : "關閉");
    changeSetting(operator(c), "ai-failure", "模擬 AI 失敗", show(getAiFailure(db)), show(enabled), () => setAiFailure(db, enabled));
    return c.json({ aiFailure: enabled });
  });
  app.put("/settings/display-time", async (c) => {
    const { displayTime } = await parse(c, z.object({ displayTime: displayTimeSchema }));
    const show = (time: string) => time.replace("T", " ");
    changeSetting(operator(c), "display-time", "展示時間", show(getDisplayTime(db)), show(displayTime), () => setDisplayTime(db, displayTime));
    return c.json({ displayTime });
  });
  app.get("/categories", (c) => c.json({ categories: catalog.categories() }));
  app.get("/templates", (c) =>
    c.json({
      templates: Object.values(taskTemplates).map(({ checkFields: _, survey: _survey, purchase: _purchase, ...t }) => t),
      placements: Object.entries(placements).map(([id, name]) => ({ id, name })),
    }),
  );

  // 點鑽管理端：品牌、產品或服務、目標客群、門市
  for (const [path, schema, kind] of [
    ["brands", brandSchema, "brand"],
    ["products", productSchema, "product"],
    ["audiences", audienceSchema, "audience"],
    ["stores", storeSchema, "store"],
  ] as const) {
    app.get(`/admin/${path}`, (c) => c.json({ items: catalog.list(kind) }));
    app.post(`/admin/${path}`, async (c) => {
      const data = (await parse(c, schema as z.ZodType)) as Record<string, unknown>;
      return c.json({ item: catalog.create(kind, data, operator(c)) }, 201);
    });
    app.put(`/admin/${path}/:id`, async (c) => {
      const data = (await parse(c, schema as z.ZodType)) as Record<string, unknown>;
      return c.json({ item: catalog.update(kind, c.req.param("id"), data, operator(c)) });
    });
  }

  // 點鑽管理端：上傳與移除圖片，請求內容就是圖片檔
  for (const target of imageSlots) {
    const path = `/admin/${target.path}/:id/${target.slot}`;
    const limit = bodyLimit({ maxSize: MAX_IMAGE_BYTES, onError: () => { throw new HttpError(422, "圖片太大，上限是 1 MB"); } });
    app.put(path, limit, async (c) => {
      const bytes = validate(imageUploadSchema, new Uint8Array(await c.req.arrayBuffer()));
      replaceImage(db, target, c.req.param("id")!, bytes, operator(c));
      return c.json({ item: catalog.get(target.kind, c.req.param("id")!) });
    });
    app.delete(path, (c) => {
      replaceImage(db, target, c.req.param("id")!, null, operator(c));
      return c.json({ item: catalog.get(target.kind, c.req.param("id")!) });
    });
  }
  app.get("/images/:id", (c) => {
    const { contentType, data } = readImage(db, c.req.param("id"));
    return c.body(data, 200, {
      "content-type": contentType,
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=31536000, immutable",
    });
  });

  // 點鑽管理端：活動
  const detail = (id: string) => {
    const campaign = findCampaign(db, id);
    return {
      campaign: withDisplayStatus(db, campaign),
      violations: reviewStored(db, campaign),
      log: campaignLog(db, id),
    };
  };
  app.get("/admin/campaign-draft/options", (c) => c.json({ ai: { provider: draftProvider.name, simulated: draftProvider.simulated } }));
  app.post("/admin/campaign-draft", async (c) =>
    c.json(await generateCampaignDraft(db, await parse(c, campaignBriefSchema), draftProvider), 201));
  app.get("/admin/campaigns", (c) => {
    const counts = surveyResponseCounts(db);
    return c.json({ campaigns: listCampaigns(db).map((x) => ({
      ...withDisplayStatus(db, x),
      responseCount: getTaskTemplate(x.templateId)?.survey ? counts.get(x.id) ?? 0 : null,
    })) });
  });
  app.get("/admin/campaigns/:id", (c) => c.json(detail(c.req.param("id"))));
  app.post("/admin/campaigns", async (c) => {
    const { actor, draft } = await parse(c, campaignWriteSchema);
    const created = createCampaign(db, actor, draft);
    return c.json(detail(created.id), 201);
  });
  app.put("/admin/campaigns/:id", async (c) => {
    const { actor, draft } = await parse(c, campaignWriteSchema);
    updateCampaign(db, c.req.param("id"), actor, draft);
    return c.json(detail(c.req.param("id")));
  });
  app.post("/admin/campaigns/:id/actions", async (c) => {
    const { actor, action, reason } = await parse(c, actionSchema);
    performAction(db, c.req.param("id"), actor, action, reason);
    return c.json(detail(c.req.param("id")));
  });

  app.get("/admin/campaigns/:id/task-records", (c) => c.json(campaignTaskRecords(db, c.req.param("id"))));
  app.get("/admin/campaigns/:id/survey-responses", (c) => 
    c.json(surveyResponses(db, c.req.param("id"), validate(responsePageSchema, c.req.query()).page)));
  app.get("/admin/campaigns/:id/participation", (c) => c.json(campaignParticipation(db, c.req.param("id"))));
  app.get("/admin/campaigns/:id/survey-summary", async (c) =>
    c.json(await summarizeSurvey(db, c.req.param("id"), surveySummary, summaryCache, c.req.query("refresh") === "1")));

  app.get("/admin/operations", (c) => c.json(listOperations(db, validate(operationQuerySchema, c.req.query()))));
  app.get("/admin/issues", (c) => c.json(listIssues(db, validate(logPageSchema, c.req.query()).page)));

  app.get("/admin/redemptions", (c) => c.json({ redemptions: adminRedemptions(db) }));

  // 門市核銷（展示用，首版不登入）
  app.get("/store/stores", (c) => c.json({ stores: storeOptions(db) }));
  app.post("/store/tickets/:id/use", async (c) =>
    c.json(useTicket(db, c.req.param("id"), (await parse(c, ticketUseSchema)).storeId)));

  // 會員端
  app.get("/member/home", (c) => c.json({
    ...memberHome(db, c.req.query("category")),
    balance: pointBalance(db, memberId),
    popularRedemptionItems: popularRedemptionItems(db, c.req.query("category")),
  }));
  app.get("/member/points", (c) => c.json(memberPoints(db, memberId)));
  app.get("/member/interests", (c) => c.json(memberInterests(db, memberId)));
  app.put("/member/interests", async (c) =>
    c.json(setMemberInterests(db, memberId, (await parse(c, interestsSchema)).categoryIds)));
  app.get("/member/recommendations", (c) => c.json(memberRecommendations(db, memberId)));
  app.get("/member/search/options", (c) => c.json({
    locations: testLocations.map(({ id, name }) => ({ id, name })),
    radiusOptions,
    ai: { provider: searchIntent.name, simulated: searchIntent.simulated },
  }));
  app.get("/member/search", (c) => c.json(memberSearch(db, memberId, validate(searchQuerySchema, c.req.query()))));
  app.get("/member/search/ai", async (c) =>
    c.json(await memberAiSearch(db, memberId, searchIntent, validate(aiSearchQuerySchema, c.req.query()))));
  // 用 POST：會員的座標不放在網址上，才不會留在主機的連線紀錄
  app.post("/member/nearby", async (c) => c.json(await memberNearby(db, memberId, searchIntent, await parse(c, nearbySchema))));
  app.get("/member/redemption-items", (c) => c.json({ items: redemptionItems(db, c.req.query("category")) }));
  app.get("/member/redemption-items/:id", (c) => c.json(memberRedemptionItem(db, memberId, c.req.param("id"))));
  app.post("/member/redemptions", async (c) => {
    const result = redeemItem(db, memberId, await parse(c, redemptionRequestSchema));
    return c.json(result, result.replayed ? 200 : 201);
  });
  app.get("/member/tickets", (c) => c.json({ tickets: memberTickets(db, memberId) }));
  app.get("/member/tickets/:id", (c) => {
    const [ticket] = memberTickets(db, memberId, c.req.param("id"));
    if (!ticket) throw new HttpError(404, "找不到票券。");
    return c.json({ ticket });
  });
  app.get("/member/completed-tasks", (c) => c.json({ tasks: memberCompletedTasks(db, memberId) }));
  app.get("/member/tasks/:id", (c) => c.json(memberTask(db, memberId, c.req.param("id"))));
  app.post("/member/tasks/:id/survey", async (c) => {
    const body = await c.req.json().catch(() => { throw new HttpError(422, "請提交有效的 JSON"); });
    const parsed = surveySubmissionSchema.safeParse(body);
    const result = submitSurvey(db, memberId, c.req.param("id"), parsed.success ? parsed.data.answers : null);
    return c.json(result, 201);
  });
  app.post("/member/tasks/:id/purchase", async (c) => {
    const { transactionId } = await parse(c, purchaseSubmissionSchema);
    return c.json(submitPurchase(db, memberId, c.req.param("id"), transactionId), 201);
  });
  app.get("/member/brands", (c) => c.json({ brands: brandDirectory(db, c.req.query("category")) }));
  app.get("/member/brands/:id", (c) => {
    const page = brandPage(db, c.req.param("id"));
    return page ? c.json(page) : c.json({ error: "找不到品牌" }, 404);
  });
  app.get("/member/stores/:id", (c) => {
    const page = storePage(db, c.req.param("id"));
    return page ? c.json(page) : c.json({ error: "找不到門市" }, 404);
  });

  return app;
}
