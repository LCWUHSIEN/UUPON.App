import { Hono, type Context } from "hono";
import { z } from "zod";
import { placements } from "../shared/campaign";
import { campaignActions } from "../shared/lifecycle";
import {
  actorSchema,
  audienceSchema,
  brandSchema,
  campaignDraftSchema,
  displayTimeSchema,
  productSchema,
  purchaseSubmissionSchema,
  storeSchema,
  surveySubmissionSchema,
} from "../shared/schemas";
import { taskTemplates } from "../shared/templates";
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
import { DEMO_MEMBER_ID } from "./members";
import { brandDirectory, brandPage, memberHome, storePage } from "./member";
import { memberPoints, pointBalance } from "./points";
import { submitPurchase } from "./purchases";
import { getDisplayTime, setDisplayTime } from "./settings";
import { campaignTaskRecords, memberTask, submitSurvey } from "./tasks";

const campaignWriteSchema = z.object({ actor: actorSchema, draft: campaignDraftSchema });
const actionSchema = z.object({
  actor: actorSchema,
  action: z.enum(campaignActions),
  reason: z.string().optional(),
});

async function parse<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const body = await c.req.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(422, result.error.issues.map((i) => i.message).join("；"));
  }
  return result.data;
}

export function createApp(db: Db, memberId = DEMO_MEMBER_ID) {
  const app = new Hono().basePath("/api");
  const catalog = createCatalog(db);

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message, violations: err.violations }, err.status);
    }
    console.error(err);
    return c.json({ error: "伺服器發生錯誤" }, 500);
  });

  // 共用設定
  app.get("/settings", (c) => c.json({ displayTime: getDisplayTime(db) }));
  app.put("/settings/display-time", async (c) => {
    const { displayTime } = await parse(c, z.object({ displayTime: displayTimeSchema }));
    setDisplayTime(db, displayTime);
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
      return c.json({ item: catalog.create(kind, data) }, 201);
    });
    app.put(`/admin/${path}/:id`, async (c) => {
      const data = (await parse(c, schema as z.ZodType)) as Record<string, unknown>;
      return c.json({ item: catalog.update(kind, c.req.param("id"), data) });
    });
  }

  // 點鑽管理端：活動
  const detail = (id: string) => {
    const campaign = findCampaign(db, id);
    return {
      campaign: withDisplayStatus(db, campaign),
      violations: reviewStored(db, campaign),
      log: campaignLog(db, id),
    };
  };
  app.get("/admin/campaigns", (c) => c.json({ campaigns: listCampaigns(db).map((x) => withDisplayStatus(db, x)) }));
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

  // 會員端
  app.get("/member/home", (c) => c.json({
    ...memberHome(db, c.req.query("category")),
    balance: pointBalance(db, memberId),
  }));
  app.get("/member/points", (c) => c.json(memberPoints(db, memberId)));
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
