import { campaignImages } from "./generatedImages";
import { mockImages, type ImageCheckProvider, type ImageProvider, type ImageSceneProvider } from "./ai/image";
import { batchImageSchema, generateImageSchema, selectImageSchema } from "../shared/schemas";
import { bodyLimit } from "hono/body-limit";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { placements } from "../shared/campaign";
import { actionLabels, campaignActions, statusLabels } from "../shared/lifecycle";
import {
  audienceSchema,
  brandSchema,
  campaignBriefSchema,
  campaignCreateSchema,
  campaignWriteSchema,
  candidateCampaignsSchema,
  candidateReplacementSchema,
  displayTimeSchema,
  imageUploadSchema,
  logPageSchema,
  operationQuerySchema,
  productSchema,
  purchaseSubmissionSchema,
  ticketTaskSubmissionSchema,
  aiSearchQuerySchema,
  interestsSchema,
  loginSchema,
  readNotificationsSchema,
  redemptionRequestSchema,
  assistantQuestionSchema,
  nearbySchema,
  responsePageSchema,
  searchQuerySchema,
  smartSearchAiSchema,
  smartSearchQuerySchema,
  storeSchema,
  giftSchema,
  ticketUseSchema,
  surveySubmissionSchema,
} from "../shared/schemas";
import { describeChanges } from "../shared/operation-log";
import { can, mayPerform, roles, signature, type AdminAccount, type Permission } from "../shared/roles";
import { radiusOptions, testLocations } from "../shared/search";
import { lateStartOptions } from "../shared/schedule";
import { getTaskTemplate, taskTemplates } from "../shared/templates";
import { logIn, logOut, sessionAccount } from "./accounts";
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
import { DEMO_MEMBER_ID, isDemoMember } from "../shared/members";
import { claimBirthdayGift, memberBirthdayGift } from "./birthday";
import { cancelGift, claimGift, createGift, giftPreview, sentGifts } from "./gifts";
import { brandDirectory, brandPage, memberCompletedTasks, memberHome, storePage } from "./member";
import { listIssues, listOperations, logOperation, recordIssue } from "./operations";
import { memberPoints, pointBalance } from "./points";
import { submitPurchase } from "./purchases";
import {
  adminRedemptions, memberRedemptionItem, memberTicket, memberTickets, redeemItem, popularRedemptionItems, redemptionItems, storeOptions, useTicket,
} from "./redemptions";
import { scriptedRedemptionAssistant, type RedemptionAssistantProvider } from "./ai/redemption-assistant";
import { askAssistant } from "./assistant";
import { ruleBasedSearchIntent, type SearchIntentProvider } from "./ai/search-intent";
import { ruleBasedCampaignCandidates, type CampaignCandidatesProvider } from "./ai/campaign-candidates";
import { campaignSource, planIds } from "./campaign-sources";
import { createFromCandidates, generateCandidates, replaceCandidate } from "./campaign-candidates";
import { keywordSurveySummary, type SurveySummaryProvider } from "./ai/survey-summary";
import { memberNotifications, readNotifications } from "./notifications";
import { memberInterests, memberRecommendations, setMemberInterests } from "./recommendations";
import { surveyChoices, summarizeSurvey, surveyResponseCounts, surveyResponses, type SummaryCache } from "./survey-summary";
import { ruleBasedSmartSearch, type SmartSearchProvider } from "./ai/smart-search";
import { memberSmartAiSearch, memberSmartSearch } from "./smart-search";
import { memberAiSearch, memberNearby, memberSearch } from "./search";
import { displayDate, getDisplayTime, setDisplayTime } from "./settings";
import { checkInToday, memberCheckIn } from "./check-ins";
import { submitTicketTask } from "./ticket-tasks";
import { campaignParticipation, passedCounts, campaignTaskRecords, memberTask, submitSurvey } from "./tasks";

const actionSchema = z.object({
  action: z.enum(campaignActions),
  reason: z.string().optional(),
  /** 開始日已過才核准時，要今天開始還是整段順延 */
  lateStart: z.enum(lateStartOptions).optional(),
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

/** 登入的帳號由 requireLogin 放進來；身分只看登入狀態，不看請求帶來的標頭或內容（ADR 0035） */
type AdminEnv = { Variables: { account: AdminAccount } };

const SESSION_COOKIE = "uupon_admin";
/** 期限由伺服器判斷，不寫進 cookie：過期後瀏覽器仍會送來，才能說明是登入失效 */
const cookieScope = { path: "/api" };
/** 線上展示由主機處理 HTTPS，再以 HTTP 轉給這裡 */
const isHttps = (c: Context) => (c.req.header("x-forwarded-proto") ?? new URL(c.req.url).protocol).startsWith("https");

function requirePermission(c: Context<AdminEnv>, permission: Permission): void {
  const { role } = c.get("account");
  if (!can(role, permission)) throw new HttpError(403, `${roles[role].label}沒有這項權限。`);
}

/** 寫進紀錄的操作者 */
const operator = (c: Context<AdminEnv>) => signature(c.get("account"));

export interface AppOptions {
  images?: ImageProvider;
  /** 產圖前寫英文畫面描述的 AI；沒有提供時直接用品牌與活動資料產圖 */
  imageScene?: ImageSceneProvider;
  /** 檢查畫好的活動圖片；沒有提供時不檢查 */
  imageCheck?: ImageCheckProvider;
  /** 折抵搜尋的 AI；預設為規則對照的模擬 AI */
  searchIntent?: SearchIntentProvider;
  smartSearch?: SmartSearchProvider;
  /** 問卷摘要的 AI；預設為關鍵字對照的模擬 AI */
  surveySummary?: SurveySummaryProvider;
  /** 用關鍵字產生活動方案；預設為規則對照的模擬 AI */
  campaignCandidates?: CampaignCandidatesProvider;
  /** 兌換助理；預設為只回答範例提問的模擬 AI */
  assistant?: RedemptionAssistantProvider;
}

export function createApp(db: Db, memberId = DEMO_MEMBER_ID, options: AppOptions = {}) {
  const assistant = options.assistant ?? scriptedRedemptionAssistant;
  const smartSearch = options.smartSearch ?? ruleBasedSmartSearch;
  const searchIntent = options.searchIntent ?? ruleBasedSearchIntent;
  const surveySummary = options.surveySummary ?? keywordSurveySummary;
  const summaryCache: SummaryCache = new Map();
  const candidatesProvider = options.campaignCandidates ?? ruleBasedCampaignCandidates;
  /** 展示用的會員切換（ADR 0018）：畫面用 x-member 標頭帶入，沒有提供時是預設會員 */
  const member = (c: Context) => {
    const id = c.req.header("x-member");
    if (id !== undefined && !isDemoMember(id)) throw new HttpError(422, "不存在的示範會員");
    return id ?? memberId;
  };
  const requireLogin: MiddlewareHandler<AdminEnv> = async (c, next) => {
    const account = sessionAccount(db, getCookie(c, SESSION_COOKIE));
    if (!account) throw new HttpError(401, "請先登入管理端");
    c.set("account", account);
    await next();
  };
  const app = new Hono<AdminEnv>().basePath("/api");
  const catalog = createCatalog(db);

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message, violations: err.violations, aiReason: err.aiReason }, err.status);
    }
    console.error(err);
    recordIssue(db, { source: "server", reason: "server-error", detail: `${c.req.method} ${c.req.path}：${err.name}: ${err.message}` });
    return c.json({ error: "伺服器發生錯誤" }, 500);
  });

  // 共用設定
  app.get("/settings", (c) => c.json({ displayTime: getDisplayTime(db) }));
  app.put("/settings/display-time", requireLogin, async (c) => {
    requirePermission(c, "demo-settings");
    const { displayTime } = await parse(c, z.object({ displayTime: displayTimeSchema }));
    const label = "展示時間";
    const [before, after] = [getDisplayTime(db), displayTime].map((time) => time.replace("T", " "));
    const actor = operator(c);
    db.transaction(() => {
      setDisplayTime(db, displayTime);
      if (before !== after) logOperation(db, actor, "edit", { kind: "setting", id: "display-time", name: label }, describeChanges([{ label, before, after }]));
    })();
    return c.json({ displayTime });
  });
  app.get("/categories", (c) => c.json({ categories: catalog.categories() }));
  app.get("/templates", (c) =>
    c.json({
      templates: Object.values(taskTemplates).map(({ checkFields: _, survey: _survey, purchase: _purchase, ticket: _ticket, ...t }) => t),
      placements: Object.entries(placements).map(([id, name]) => ({ id, name })),
    }),
  );

  // 點鑽管理端：登入與登出。其他 /admin 路由都要先登入（ADR 0035）
  app.post("/admin/login", async (c) => {
    const { account: id, password } = await parse(c, loginSchema);
    const { account, token } = await logIn(db, id, password);
    setCookie(c, SESSION_COOKIE, token, { ...cookieScope, httpOnly: true, sameSite: "Strict", secure: isHttps(c) });
    return c.json({ account });
  });
  app.post("/admin/logout", (c) => {
    logOut(db, getCookie(c, SESSION_COOKIE));
    deleteCookie(c, SESSION_COOKIE, cookieScope);
    return c.json({ account: null });
  });
  app.get("/admin/session", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    const account = sessionAccount(db, token);
    // 有憑證卻找不到登入狀態：登入過，但已經失效
    return c.json({ account, expired: account === null && token !== undefined });
  });
  app.use("/admin/*", requireLogin);

  // 點鑽管理端：品牌、產品或服務、目標客群、門市
  for (const [path, schema, kind] of [
    ["brands", brandSchema, "brand"],
    ["products", productSchema, "product"],
    ["audiences", audienceSchema, "audience"],
    ["stores", storeSchema, "store"],
  ] as const) {
    app.get(`/admin/${path}`, (c) => c.json({ items: catalog.list(kind) }));
    app.post(`/admin/${path}`, async (c) => {
      requirePermission(c, "catalog-edit");
      const data = (await parse(c, schema as z.ZodType)) as Record<string, unknown>;
      return c.json({ item: catalog.create(kind, data, operator(c)) }, 201);
    });
    app.put(`/admin/${path}/:id`, async (c) => {
      requirePermission(c, "catalog-edit");
      const data = (await parse(c, schema as z.ZodType)) as Record<string, unknown>;
      return c.json({ item: catalog.update(kind, c.req.param("id"), data, operator(c)) });
    });
  }

  // 點鑽管理端：上傳與移除圖片，請求內容就是圖片檔
  for (const target of imageSlots) {
    const path = `/admin/${target.path}/:id/${target.slot}`;
    const limit = bodyLimit({ maxSize: MAX_IMAGE_BYTES, onError: () => { throw new HttpError(422, "圖片太大，上限是 1 MB"); } });
    app.put(path, limit, async (c) => {
      requirePermission(c, "catalog-edit");
      const bytes = validate(imageUploadSchema, new Uint8Array(await c.req.arrayBuffer()));
      replaceImage(db, target, c.req.param("id")!, bytes, operator(c));
      return c.json({ item: catalog.get(target.kind, c.req.param("id")!) });
    });
    app.delete(path, (c) => {
      requirePermission(c, "catalog-edit");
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
  const generation = campaignImages(db, options.images ?? mockImages, options.imageScene, options.imageCheck);
  const detail = (id: string) => {
    const campaign = findCampaign(db, id);
    return {
      generation: generation.state(id),
      campaign: withDisplayStatus(db, campaign),
      violations: reviewStored(db, campaign),
      today: displayDate(db),
      log: campaignLog(db, id),
      source: campaignSource(db, id),
    };
  };
  // 方案只回傳給畫面暫存，選中的才由最後一支 API 建立活動（ADR 0037）
  app.get("/admin/campaign-candidates/options", (c) => c.json({ ai: { provider: candidatesProvider.name, simulated: candidatesProvider.simulated } }));
  app.post("/admin/campaign-candidates", async (c) => {
    requirePermission(c, "campaign-edit");
    const brief = await parse(c, campaignBriefSchema);
    // 自動發布等於核准，沒有審核權限的角色不能用它繞過審核
    if (brief.autoPublish) requirePermission(c, "campaign-review");
    return c.json(await generateCandidates(db, brief, candidatesProvider));
  });
  app.post("/admin/campaign-candidates/replacement", async (c) => {
    requirePermission(c, "campaign-edit");
    const { brief, kept, replaced } = await parse(c, candidateReplacementSchema);
    return c.json(await replaceCandidate(db, brief, kept, replaced, candidatesProvider));
  });
  app.post("/admin/campaign-candidates/campaigns", async (c) => {
    requirePermission(c, "campaign-edit");
    const { brief, candidates } = await parse(c, candidateCampaignsSchema);
    if (brief.autoPublish) requirePermission(c, "campaign-review");
    return c.json(createFromCandidates(db, brief, candidates, operator(c), candidatesProvider), 201);
  });
  app.get("/admin/campaigns", (c) => {
    const counts = surveyResponseCounts(db);
    const passed = passedCounts(db);
    const plans = planIds(db);
    return c.json({ campaigns: listCampaigns(db).map((x) => ({
      ...withDisplayStatus(db, x),
      responseCount: getTaskTemplate(x.templateId)?.survey ? counts.get(x.id) ?? 0 : null,
      passedCount: passed.get(x.id) ?? 0,
      planId: plans.get(x.id) ?? null,
    })) });
  });
  app.get("/admin/campaigns/:id", (c) => c.json(detail(c.req.param("id"))));
  app.post("/admin/campaigns", async (c) => {
    requirePermission(c, "campaign-edit");
    const { draft, photo, copyFrom, images } = await parse(c, campaignCreateSchema);
    const created = db.transaction(() => {
      const campaign = createCampaign(db, operator(c), draft, photo, copyFrom);
      if (images) generation.adopt(campaign.id, images.batchId, images.imageId, operator(c));
      return campaign;
    })();
    return c.json(detail(created.id), 201);
  });
  app.put("/admin/campaigns/:id", async (c) => {
    requirePermission(c, "campaign-edit");
    const { draft, photo } = await parse(c, campaignWriteSchema);
    updateCampaign(db, c.req.param("id"), operator(c), draft, photo);
    return c.json(detail(c.req.param("id")));
  });
  app.post("/admin/image-batches", async (c) => {
    requirePermission(c, "campaign-edit");
    const { batchId, count, theme } = await parse(c, batchImageSchema);
    return c.json(await generation.generateForBatch(batchId, count, theme, operator(c)), 201);
  });
  app.post("/admin/campaigns/:id/images", async (c) => {
    requirePermission(c, "campaign-edit");
    const { count, theme } = await parse(c, generateImageSchema);
    const id = c.req.param("id");
    await generation.generateForCampaign(id, count, theme, operator(c));
    return c.json(detail(id));
  });
  app.post("/admin/campaigns/:id/images/select", async (c) => {
    requirePermission(c, "campaign-edit");
    const { imageId } = await parse(c, selectImageSchema);
    const id = c.req.param("id");
    generation.select(id, imageId, operator(c));
    return c.json(detail(id));
  });
  app.post("/admin/campaigns/:id/actions", async (c) => {
    const { action, reason, lateStart } = await parse(c, actionSchema);
    const { status, displayStatus } = withDisplayStatus(db, findCampaign(db, c.req.param("id")));
    const { role } = c.get("account");
    if (!mayPerform(role, status, action, displayStatus)) {
      throw new HttpError(403, `${roles[role].label}不能對${statusLabels[status]}的活動執行「${actionLabels[action]}」。`);
    }
    performAction(db, c.req.param("id"), operator(c), action, reason, lateStart);
    return c.json(detail(c.req.param("id")));
  });

  app.get("/admin/campaigns/:id/task-records", (c) => c.json(campaignTaskRecords(db, c.req.param("id"))));
  app.get("/admin/campaigns/:id/survey-choices", (c) => c.json(surveyChoices(db, c.req.param("id"))));
  app.get("/admin/campaigns/:id/survey-responses", (c) => 
    c.json(surveyResponses(db, c.req.param("id"), validate(responsePageSchema, c.req.query()).page)));
  app.get("/admin/campaigns/:id/participation", (c) => c.json(campaignParticipation(db, c.req.param("id"))));
  app.get("/admin/campaigns/:id/survey-summary", async (c) =>
    c.json(await summarizeSurvey(db, c.req.param("id"), surveySummary, summaryCache, c.req.query("refresh") === "1")));

  app.get("/admin/operations", (c) => {
    requirePermission(c, "operations-view");
    return c.json(listOperations(db, validate(operationQuerySchema, c.req.query())));
  });
  app.get("/admin/issues", (c) => {
    requirePermission(c, "issues-view");
    return c.json(listIssues(db, validate(logPageSchema, c.req.query()).page));
  });

  app.get("/admin/redemptions", (c) => c.json({ redemptions: adminRedemptions(db) }));

  // 門市核銷（展示用，首版不登入）
  app.get("/store/stores", (c) => c.json({ stores: storeOptions(db) }));
  app.post("/store/tickets/:code/use", async (c) =>
    c.json(useTicket(db, c.req.param("code"), (await parse(c, ticketUseSchema)).storeId)));

  // 會員端
  app.get("/member/home", (c) => c.json({
    ...memberHome(db, member(c), c.req.query("category")),
    balance: pointBalance(db, member(c)),
    popularRedemptionItems: popularRedemptionItems(db, c.req.query("category")),
  }));
  app.get("/member/points", (c) => c.json(memberPoints(db, member(c))));
  app.get("/member/interests", (c) => c.json(memberInterests(db, member(c))));
  app.put("/member/interests", async (c) =>
    c.json(setMemberInterests(db, member(c), (await parse(c, interestsSchema)).categoryIds)));
  app.get("/member/recommendations", (c) => c.json(memberRecommendations(db, member(c))));
  app.get("/member/smart-search", (c) => c.json(memberSmartSearch(db, member(c), validate(smartSearchQuerySchema, c.req.query()).q)));
  // 只查詢，不改變資料；用 POST 是因為會用掉 AI 額度，不該被快取或預先載入
  app.post("/member/smart-search/ai", async (c) => c.json(await memberSmartAiSearch(db, member(c), smartSearch, await parse(c, smartSearchAiSchema))));
  app.get("/member/search/options", (c) => c.json({
    locations: testLocations.map(({ id, name }) => ({ id, name })),
    radiusOptions,
    ai: { provider: searchIntent.name, simulated: searchIntent.simulated },
  }));
  app.get("/member/search", (c) => c.json(memberSearch(db, member(c), validate(searchQuerySchema, c.req.query()))));
  app.get("/member/search/ai", async (c) =>
    c.json(await memberAiSearch(db, member(c), searchIntent, validate(aiSearchQuerySchema, c.req.query()))));
  // 用 POST：會員的座標不放在網址上，才不會留在主機的連線紀錄
  app.post("/member/nearby", async (c) => c.json(memberNearby(db, member(c), await parse(c, nearbySchema))));
  // 兌換助理：AI 只能使用唯讀工具，兌換仍由會員從 /member/redemptions 確認
  app.get("/member/check-in", (c) => c.json({ checkIn: memberCheckIn(db, member(c)) }));
  app.post("/member/check-in", (c) => c.json(checkInToday(db, member(c))));
  app.get("/member/birthday-gift", (c) => c.json({ gift: memberBirthdayGift(db, member(c)) }));
  app.post("/member/birthday-gift/claim", (c) => c.json(claimBirthdayGift(db, member(c))));
  app.get("/member/notifications", (c) => c.json(memberNotifications(db, member(c))));
  app.post("/member/notifications/read", async (c) =>
    c.json(readNotifications(db, member(c), (await parse(c, readNotificationsSchema)).keys)));
  app.get("/member/assistant", (c) => c.json({ ai: { provider: assistant.name, simulated: assistant.simulated } }));
  app.post("/member/assistant", async (c) =>
    c.json(await askAssistant(db, member(c), assistant, await parse(c, assistantQuestionSchema))));
  app.get("/member/redemption-items", (c) => c.json({ items: redemptionItems(db, c.req.query("category")) }));
  app.get("/member/redemption-items/:id", (c) => c.json(memberRedemptionItem(db, member(c), c.req.param("id"))));
  app.post("/member/redemptions", async (c) => {
    const result = redeemItem(db, member(c), await parse(c, redemptionRequestSchema));
    return c.json(result, result.replayed ? 200 : 201);
  });
  app.get("/member/tickets", (c) => c.json({ tickets: memberTickets(db, member(c)) }));
  app.get("/member/tickets/:id", (c) => c.json({ ticket: memberTicket(db, member(c), c.req.param("id")) }));
  // 好友贈券（ADR 0018）
  app.post("/member/tickets/:id/gift", async (c) =>
    c.json({ ticket: createGift(db, member(c), c.req.param("id"), (await parse(c, giftSchema)).message) }, 201));
  app.delete("/member/tickets/:id/gift", (c) => c.json({ ticket: cancelGift(db, member(c), c.req.param("id")) }));
  app.get("/member/sent-gifts", (c) => c.json({ gifts: sentGifts(db, member(c)) }));
  app.get("/member/gifts/:token", (c) => c.json({ gift: giftPreview(db, member(c), c.req.param("token")) }));
  app.post("/member/gifts/:token/claim", (c) => c.json(claimGift(db, member(c), c.req.param("token"))));
  app.get("/member/completed-tasks", (c) => c.json({ tasks: memberCompletedTasks(db, member(c)) }));
  app.get("/member/tasks/:id", (c) => c.json(memberTask(db, member(c), c.req.param("id"))));
  app.post("/member/tasks/:id/survey", async (c) => {
    const body = await c.req.json().catch(() => { throw new HttpError(422, "請提交有效的 JSON"); });
    const parsed = surveySubmissionSchema.safeParse(body);
    const result = submitSurvey(db, member(c), c.req.param("id"), parsed.success ? parsed.data.answers : null);
    return c.json(result, 201);
  });
  app.post("/member/tasks/:id/purchase", async (c) => {
    const { transactionId } = await parse(c, purchaseSubmissionSchema);
    return c.json(submitPurchase(db, member(c), c.req.param("id"), transactionId), 201);
  });
  app.post("/member/tasks/:id/ticket", async (c) => {
    const { recordId } = await parse(c, ticketTaskSubmissionSchema);
    return c.json(submitTicketTask(db, member(c), c.req.param("id"), recordId), 201);
  });
  app.get("/member/brands", (c) => c.json({ brands: brandDirectory(db, c.req.query("category")) }));
  app.get("/member/brands/:id", (c) => {
    const page = brandPage(db, member(c), c.req.param("id"));
    return page ? c.json(page) : c.json({ error: "找不到品牌" }, 404);
  });
  app.get("/member/stores/:id", (c) => {
    const page = storePage(db, c.req.param("id"));
    return page ? c.json(page) : c.json({ error: "找不到門市" }, 404);
  });

  return app;
}
