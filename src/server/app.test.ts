import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { migrateDatabase, openDatabase, type Db } from "./db";
import { seedDemo } from "./seed";

type App = ReturnType<typeof createApp>;
let app: App;
let db: Db;

async function call(method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const validDraft = {
  name: "冬季新品問卷",
  brandId: "brand-cloudbean",
  storeIds: ["store-cloudbean-xinyi"],
  templateId: "survey",
  templateFields: { questions: ["你想試喝冬季新品嗎？"] },
  copy: "完成問卷送 50 點",
  startDate: "2026-12-20",
  endDate: "2027-01-31",
  reward: 50,
  quota: 100,
  budget: 5000,
  placement: "home-featured",
};

async function createDraft(overrides: Record<string, unknown> = {}) {
  const res = await call("POST", "/api/admin/campaigns", { actor: "小美", draft: { ...validDraft, ...overrides } });
  expect(res.status).toBe(201);
  return res.body.campaign.id as string;
}

const act = (id: string, action: string, reason?: string) =>
  call("POST", `/api/admin/campaigns/${id}/actions`, { actor: "審核者阿明", action, reason });

async function homeCampaignIds() {
  const res = await call("GET", "/api/member/home");
  return (res.body.campaigns as { id: string }[]).map((c) => c.id);
}

beforeEach(() => {
  db = openDatabase(":memory:");
  seedDemo(db);
  app = createApp(db);
});

afterEach(() => db.close());

describe("活動核准並發布後，會員首頁才看得到", () => {
  it("草稿、待審核都看不到；核准並發布後出現在設定的版位", async () => {
    const id = await createDraft();
    expect(await homeCampaignIds()).not.toContain(id);

    expect((await act(id, "submit")).status).toBe(200);
    expect(await homeCampaignIds()).not.toContain(id);

    const published = await act(id, "approve-and-publish");
    expect(published.status).toBe(200);
    expect(published.body.campaign.status).toBe("published");

    const home = await call("GET", "/api/member/home");
    const shown = home.body.campaigns.find((c: { id: string }) => c.id === id);
    expect(shown).toMatchObject({ placement: "home-featured", brand: { id: "brand-cloudbean", name: "雲豆咖啡" } });
  });
});

describe("審核規則擋下的活動不能發布", () => {
  it("超出預算的活動核准並發布失敗，仍是待審核且會員看不到", async () => {
    const id = await createDraft({ budget: 4000 });
    await act(id, "submit");
    const res = await act(id, "approve-and-publish");
    expect(res.status).toBe(422);
    expect(res.body.violations.map((v: { code: string }) => v.code)).toContain("over-budget");
    expect((await call("GET", `/api/admin/campaigns/${id}`)).body.campaign.status).toBe("pending");
    expect(await homeCampaignIds()).not.toContain(id);
  });

  it("草稿不能直接核准並發布", async () => {
    const id = await createDraft();
    expect((await act(id, "approve-and-publish")).status).toBe(409);
  });

  it("草稿可以先存不完整的內容，審核規則列出缺少的欄位", async () => {
    const res = await call("POST", "/api/admin/campaigns", { actor: "小美", draft: { name: "只有名稱" } });
    expect(res.status).toBe(201);
    expect(res.body.violations.map((v: { code: string }) => v.code)).toContain("missing-field");
  });
});

describe("會員端依活動期間顯示", () => {
  it("已發布但未開始的活動到開始日才出現，過了結束日就消失並顯示已結束", async () => {
    const id = await createDraft({ startDate: "2027-01-10", endDate: "2027-01-31" });
    await act(id, "submit");
    await act(id, "approve-and-publish");
    expect((await call("GET", `/api/admin/campaigns/${id}`)).body.campaign.displayStatus).toBe("published-not-started");
    expect(await homeCampaignIds()).not.toContain(id);

    await call("PUT", "/api/settings/display-time", { displayTime: "2027-01-10T09:00" });
    expect(await homeCampaignIds()).toContain(id);

    await call("PUT", "/api/settings/display-time", { displayTime: "2027-02-01T00:00" });
    expect(await homeCampaignIds()).not.toContain(id);
    expect((await call("GET", `/api/admin/campaigns/${id}`)).body.campaign.displayStatus).toBe("ended");
  });
});

describe("退回、取消與下架", () => {
  it("退回必須附原因，活動回到草稿並顯示退回原因", async () => {
    const id = await createDraft();
    await act(id, "submit");
    expect((await act(id, "return")).status).toBe(422);
    const res = await act(id, "return", "文案請加上活動期間");
    expect(res.body.campaign).toMatchObject({ status: "draft", returnReason: "文案請加上活動期間" });
    expect(res.body.log.at(-1)).toMatchObject({ actor: "審核者阿明", action: "return", detail: "文案請加上活動期間" });
  });

  it("下架必須附原因，活動立即從會員端消失且不能再發布", async () => {
    const id = await createDraft();
    await act(id, "submit");
    await act(id, "approve-and-publish");
    expect((await act(id, "take-down")).status).toBe(422);
    const res = await act(id, "take-down", "品牌要求暫停");
    expect(res.body.campaign.status).toBe("taken-down");
    expect(await homeCampaignIds()).not.toContain(id);
    expect((await act(id, "approve-and-publish")).status).toBe(409);
  });

  it("待審核的活動可以附原因取消，已發布的活動不能取消", async () => {
    const id = await createDraft();
    await act(id, "submit");
    expect((await act(id, "cancel", "品牌撤回需求")).body.campaign.status).toBe("cancelled");

    const other = await createDraft();
    await act(other, "submit");
    await act(other, "approve-and-publish");
    expect((await act(other, "cancel", "改用下架")).status).toBe(409);
  });
});

describe("審核者修改待審核的活動", () => {
  it("修改會寫入活動紀錄並列出改了哪些欄位", async () => {
    const id = await createDraft();
    await act(id, "submit");
    const res = await call("PUT", `/api/admin/campaigns/${id}`, {
      actor: "審核者阿明",
      draft: { ...validDraft, copy: "完成問卷立即送 50 點", placement: "task-center-top" },
    });
    expect(res.status).toBe(200);
    expect(res.body.campaign).toMatchObject({ status: "pending", placement: "task-center-top" });
    expect(res.body.log.at(-1)).toMatchObject({ actor: "審核者阿明", action: "edit", detail: "修改：活動文案、版位" });
  });

  it("已發布的活動不能修改", async () => {
    const id = await createDraft();
    await act(id, "submit");
    await act(id, "approve-and-publish");
    const res = await call("PUT", `/api/admin/campaigns/${id}`, { actor: "小美", draft: { ...validDraft, copy: "改" } });
    expect(res.status).toBe(409);
  });
});

describe("點鑽管理端查閱活動狀態", () => {
  it("活動列表列出各活動的顯示狀態", async () => {
    const draft = await createDraft();
    const pending = await createDraft();
    await act(pending, "submit");
    const res = await call("GET", "/api/admin/campaigns");
    const status = (id: string) => res.body.campaigns.find((c: { id: string }) => c.id === id).displayStatus;
    expect(status(draft)).toBe("draft");
    expect(status(pending)).toBe("pending");
    expect(status("campaign-wheatfield-demo")).toBe("published");
  });
});

describe("會員端的類別、品牌與門市", () => {
  it("首頁依品牌類別篩選活動", async () => {
    const id = await createDraft();
    await act(id, "submit");
    await act(id, "approve-and-publish");
    const coffee = await call("GET", "/api/member/home?category=coffee");
    expect(coffee.body.campaigns.map((c: { id: string }) => c.id)).toEqual([id]);
    const bakery = await call("GET", "/api/member/home?category=bakery");
    expect(bakery.body.campaigns.map((c: { id: string }) => c.id)).toEqual(["campaign-wheatfield-demo"]);
  });

  it("品牌目錄依類別列出品牌", async () => {
    const all = await call("GET", "/api/member/brands");
    expect(all.body.brands.map((b: { name: string }) => b.name)).toEqual(["雲豆咖啡", "麥穗烘焙所"]);
    const bakery = await call("GET", "/api/member/brands?category=bakery");
    expect(bakery.body.brands.map((b: { name: string }) => b.name)).toEqual(["麥穗烘焙所"]);
  });

  it("品牌頁顯示類別、上架中的活動與門市；門市頁顯示營業中或已打烊", async () => {
    const id = await createDraft();
    await act(id, "submit");
    await act(id, "approve-and-publish");
    const brand = await call("GET", "/api/member/brands/brand-cloudbean");
    expect(brand.body.brand.category.name).toBe("咖啡");
    expect(brand.body.campaigns.map((c: { id: string }) => c.id)).toEqual([id]);
    expect(brand.body.stores.map((s: { name: string }) => s.name)).toEqual(["雲豆咖啡 信義店", "雲豆咖啡 大安店"]);

    // 示範展示時間 2026-12-20（日）10:00：信義店 07:30–20:00 營業中
    const xinyi = await call("GET", "/api/member/stores/store-cloudbean-xinyi");
    expect(xinyi.body.store).toMatchObject({ address: "台北市信義區松仁路 100 號", openNow: true });
    // 2026-12-21 是週一，大安店公休
    await call("PUT", "/api/settings/display-time", { displayTime: "2026-12-21T12:00" });
    const daan = await call("GET", "/api/member/stores/store-cloudbean-daan");
    expect(daan.body.store.openNow).toBe(false);
  });
});

describe("維護品牌、產品或服務、目標客群與門市", () => {
  it("新增的品牌與門市可以用來建立並發布活動", async () => {
    const brand = await call("POST", "/api/admin/brands", { name: "測試茶飲", categoryId: "drinks", description: "" });
    expect(brand.status).toBe(201);
    const hours = Array.from({ length: 7 }, () => ({ open: "10:00", close: "22:00" }));
    const store = await call("POST", "/api/admin/stores", {
      brandId: brand.body.item.id, name: "測試茶飲 一號店", address: "台北市中正區測試路 1 號", lat: 25.04, lng: 121.51, hours,
    });
    expect(store.status).toBe(201);
    expect((await call("POST", "/api/admin/products", { brandId: brand.body.item.id, name: "烏龍茶" })).status).toBe(201);
    expect((await call("POST", "/api/admin/audiences", { name: "下午茶族群" })).status).toBe(201);

    const id = await createDraft({ brandId: brand.body.item.id, storeIds: [store.body.item.id] });
    await act(id, "submit");
    expect((await act(id, "approve-and-publish")).status).toBe(200);
    expect(await homeCampaignIds()).toContain(id);
  });

  it("修改品牌類別後，品牌目錄跟著改變", async () => {
    await call("PUT", "/api/admin/brands/brand-wheatfield", { name: "麥穗烘焙所", categoryId: "dining", description: "" });
    const dining = await call("GET", "/api/member/brands?category=dining");
    expect(dining.body.brands.map((b: { name: string }) => b.name)).toEqual(["麥穗烘焙所"]);
  });

  it("門市缺少營業時間或不存在的品牌會被拒絕", async () => {
    expect((await call("POST", "/api/admin/stores", { brandId: "brand-cloudbean", name: "x", address: "y", hours: [] })).status).toBe(422);
    const hours = Array.from({ length: 7 }, () => null);
    expect((await call("POST", "/api/admin/stores", { brandId: "nope", name: "x", address: "y", hours })).status).toBe(422);
  });

  it("適用門市不屬於活動品牌時不能核准並發布", async () => {
    const id = await createDraft({ storeIds: ["store-wheatfield-zhongshan"] });
    await act(id, "submit");
    const res = await act(id, "approve-and-publish");
    expect(res.status).toBe(422);
    expect(res.body.violations.map((v: { code: string }) => v.code)).toContain("store-not-in-brand");
  });
});

describe("審查後補充", () => {
  it("未建立示範資料的資料庫也有品牌類別清單，可以新增品牌", async () => {
    app = createApp(openDatabase(":memory:"));
    const categories = await call("GET", "/api/categories");
    expect(categories.body.categories.map((c: { name: string }) => c.name)).toEqual(["咖啡", "餐飲", "烘焙甜點", "飲料", "生活零售"]);
    expect((await call("POST", "/api/admin/brands", { name: "新品牌", categoryId: "coffee" })).status).toBe(201);
  });

  it("打烊時間不晚於開店時間的門市營業時間會被拒絕", async () => {
    const hours = Array.from({ length: 7 }, () => ({ open: "18:00", close: "02:00" }));
    const res = await call("POST", "/api/admin/stores", { brandId: "brand-cloudbean", name: "夜間店", address: "台北市", hours });
    expect(res.status).toBe(422);
  });

  it("會員首頁的活動附上適用門市，讓會員從活動前往門市頁", async () => {
    const id = await createDraft({ storeIds: ["store-cloudbean-xinyi", "store-cloudbean-daan"] });
    await act(id, "submit");
    await act(id, "approve-and-publish");
    const home = await call("GET", "/api/member/home");
    const shown = home.body.campaigns.find((c: { id: string }) => c.id === id);
    expect(shown.stores).toEqual([
      { id: "store-cloudbean-daan", name: "雲豆咖啡 大安店" },
      { id: "store-cloudbean-xinyi", name: "雲豆咖啡 信義店" },
    ]);
  });
});

const validAnswers = { answers: [{ questionIndex: 0, optionId: "interested" }] };
const taskPath = (id: string) => `/api/member/tasks/${id}`;
const surveyPath = (id: string) => `${taskPath(id)}/survey`;
const records = (id: string) => call("GET", `/api/admin/campaigns/${id}/task-records`);
const points = () => call("GET", "/api/member/points");
const storedResponseId = (verificationId: number) =>
  db.prepare("SELECT response_id FROM task_verifications WHERE id = ?").pluck().get(verificationId);
const countResponses = (id: string) =>
  db.prepare("SELECT COUNT(*) FROM survey_responses WHERE campaign_id = ?").pluck().get(id);
const setTime = (displayTime: string) => call("PUT", "/api/settings/display-time", { displayTime });

async function publishedSurvey(overrides: Record<string, unknown> = {}) {
  const id = await createDraft(overrides);
  expect((await act(id, "submit")).status).toBe(200);
  expect((await act(id, "approve-and-publish")).status).toBe(200);
  return id;
}

describe("品牌問卷、任務驗證及點數", () => {
  it("在活動開始日完成品牌問卷，會員與點鑽管理端看到同一筆發點", async () => {
    const id = await publishedSurvey();
    const detail = await call("GET", taskPath(id));
    expect(detail).toMatchObject({
      status: 200,
      body: {
        name: validDraft.name, eligibility: "eligible", progress: "not-started", reward: 50,
        questions: [{ index: 0, text: "你想試喝冬季新品嗎？", options: expect.arrayContaining([{ value: "interested", label: expect.any(String) }]) }],
      },
    });
    expect(detail.body.requirement).toContain("每題");
    expect(await points()).toEqual({ status: 200, body: { balance: 0, transactions: [] } });

    const result = await call("POST", surveyPath(id), validAnswers);
    expect(result).toMatchObject({ status: 201, body: {
      balance: 50, progress: "completed",
      transaction: { campaignId: id, delta: 50, sourceKind: "task-grant", sourceId: expect.stringMatching(/^verification:/) },
    } });
    expect((await call("GET", taskPath(id))).body).toMatchObject({ eligibility: "already-claimed", progress: "completed" });
    expect((await points()).body).toEqual({ balance: 50, transactions: [result.body.transaction] });
    const admin = await records(id);
    expect(admin.body.verifications).toEqual([expect.objectContaining({
      result: "passed", reason: null, memberId: "demo-member",
      displayTime: "2026-12-20T10:00",
    })]);
    expect(admin.body.grants).toEqual([expect.objectContaining({
      id: result.body.transaction.id, delta: 50, verificationId: admin.body.verifications[0].id,
    })]);
    expect(storedResponseId(admin.body.verifications[0].id)).toEqual(expect.any(String));
    expect(admin.body).not.toHaveProperty("responses");
    expect(JSON.stringify(admin.body)).not.toContain("我會想試試看");
    expect(countResponses(id)).toBe(1);
    expect((await records("campaign-wheatfield-demo")).body).toEqual({ verifications: [], grants: [] });
  });

  it("管理端驗證紀錄不揭露回覆識別，資料庫仍可追溯成功驗證", async () => {
    const id = await publishedSurvey();
    expect((await call("POST", surveyPath(id), { answers: [] })).status).toBe(422);
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    const admin = await records(id);
    expect(admin.status).toBe(200);
    expect(admin.body.verifications).toEqual([
      expect.objectContaining({ result: "rejected", memberId: "demo-member" }),
      expect.objectContaining({ result: "passed", memberId: "demo-member" }),
    ]);
    const rejectedId = admin.body.verifications[0].id;
    const passedId = admin.body.verifications[1].id;
    expect(storedResponseId(rejectedId)).toBeNull();
    const responseId = storedResponseId(passedId);
    expect(responseId).toEqual(expect.any(String));
    expect(db.prepare("SELECT campaign_id FROM survey_responses WHERE id = ?").pluck().get(responseId)).toBe(id);
    const body = JSON.stringify(admin.body);
    expect(body).not.toContain(String(responseId));
    expect(body).not.toContain("responseId");
    expect(body).not.toContain("response_id");
    expect(body).not.toContain("我會想試試看");
    expect(admin.body.grants).toEqual([expect.objectContaining({ verificationId: passedId, delta: 50 })]);
  });

  it.each([
    ["campaign-wheatfield-demo", "你想試吃酸種麵包嗎？"],
    ["campaign-cloudbean-survey", "你想試喝季節新品嗎？"],
  ])("示範活動 %s 的題目可用固定模擬選項回答", async (id, question) => {
    if (id === "campaign-cloudbean-survey") {
      expect((await act(id, "submit")).status).toBe(200);
      expect((await act(id, "approve-and-publish")).status).toBe(200);
    }
    expect(await call("GET", taskPath(id))).toMatchObject({
      status: 200,
      body: { questions: [{ index: 0, text: question, options: [
        { value: "interested", label: "我會想試試看" },
        { value: "unsure", label: "我想再了解" },
        { value: "not-interested", label: "目前沒有興趣" },
      ] }] },
    });
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    expect(db.prepare("SELECT answers FROM survey_responses WHERE campaign_id = ?").pluck().get(id))
      .toBe(JSON.stringify(["我會想試試看"]));
  });

  it.each([
    { answers: [{ questionIndex: 0, optionId: "  " }] },
    { answers: [] },
    { answers: [{ questionIndex: 0, optionId: "不在清單的文字" }] },
    { answers: [{ questionIndex: 1, optionId: "interested" }] },
    { answers: [{ questionIndex: 0, optionId: "interested" }, { questionIndex: 0, optionId: "interested" }] },
    { answers: [{ questionIndex: "0", optionId: "interested" }] },
    { ...validAnswers, memberId: "other-member", reward: 999 },
  ])("拒絕空白、漏答或非法輸入 %j，只保留失敗原因", async (body) => {
    const id = await publishedSurvey();
    expect(await call("POST", surveyPath(id), body)).toMatchObject({
      status: 422, body: { violations: [{ code: "invalid-answers" }] },
    });
    const admin = await records(id);
    expect(admin.body.verifications).toEqual([expect.objectContaining({
      result: "rejected", reason: "invalid-answers",
    })]);
    expect(storedResponseId(admin.body.verifications[0].id)).toBeNull();
    expect(admin.body.grants).toEqual([]);
    expect(countResponses(id)).toBe(0);
    expect((await points()).body).toEqual({ balance: 0, transactions: [] });
  });

  it("重複提交及回撥展示時間都不能再次發點", async () => {
    const id = await publishedSurvey();
    await setTime("2027-01-31T23:59");
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    await setTime("2026-12-20T10:00");
    expect(await call("POST", surveyPath(id), validAnswers)).toMatchObject({
      status: 409, body: { violations: [{ code: "already-claimed" }] },
    });
    expect((await points()).body.balance).toBe(50);
    expect(countResponses(id)).toBe(1);
    const { body: { verifications } } = await records(id);
    expect(verifications).toEqual([
      expect.objectContaining({ result: "passed" }),
      expect.objectContaining({ result: "rejected", reason: "already-claimed" }),
    ]);
    expect(storedResponseId(verifications[1].id)).toBeNull();
  });

  it.each(["2026-12-19T23:59", "2027-02-01T00:00"])("展示時間 %s 在活動期間外，不能發點", async (time) => {
    const id = await publishedSurvey();
    await setTime(time);
    expect((await call("GET", taskPath(id))).status).toBe(404);
    expect(await call("POST", surveyPath(id), validAnswers)).toMatchObject({
      status: 409, body: { violations: [{ code: "inactive" }] },
    });
    const { body: { verifications } } = await records(id);
    expect(verifications).toEqual([
      expect.objectContaining({ result: "rejected", reason: "inactive" }),
    ]);
    expect(storedResponseId(verifications[0].id)).toBeNull();
    expect(countResponses(id)).toBe(0);
    expect((await points()).body.balance).toBe(0);
  });

  it("活動缺少必要日期或下架後，提交不能發點", async () => {
    const incompleteId = await publishedSurvey();
    db.prepare("UPDATE campaigns SET start_date = NULL WHERE id = ?").run(incompleteId);
    const removedId = await publishedSurvey();
    await act(removedId, "take-down", "展示測試");
    for (const id of [incompleteId, removedId]) {
      expect(await homeCampaignIds()).not.toContain(id);
      expect((await call("GET", taskPath(id))).status).toBe(404);
      expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(409);
      expect(countResponses(id)).toBe(0);
    }
    expect((await points()).body.balance).toBe(0);
  });

  it("指定消費活動不能透過品牌問卷發點", async () => {
    const id = await publishedSurvey({ templateId: "purchase", templateFields: { minSpend: 100 } });
    expect((await call("GET", taskPath(id))).status).toBe(404);
    expect(await call("POST", surveyPath(id), validAnswers)).toMatchObject({
      status: 409, body: { violations: [{ code: "unsupported-task" }] },
    });
    expect(countResponses(id)).toBe(0);
    expect((await points()).body.balance).toBe(0);
  });

  it("兩個模擬會員競爭最後一個名額，只有一人成功", async () => {
    const id = await publishedSurvey({ quota: 1, budget: 50 });
    db.prepare("INSERT INTO members (id) VALUES (?)").run("demo-member-two");
    const secondApp = createApp(db, "demo-member-two");
    const submit = (instance: App) => instance.request(surveyPath(id), {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(validAnswers),
    });
    const responses = await Promise.all([submit(app), submit(secondApp)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const rejected = responses.findIndex((response) => response.status === 409);
    expect(await responses[rejected].json()).toMatchObject({ violations: [{ code: "quota-exhausted" }] });
    const loser = [app, secondApp][rejected];
    expect(await (await loser.request(taskPath(id))).json()).toMatchObject({
      eligibility: "quota-exhausted", progress: "not-started",
    });
    expect(await (await loser.request("/api/member/points")).json()).toEqual({ balance: 0, transactions: [] });
    expect(countResponses(id)).toBe(1);
    expect((await records(id)).body.grants).toHaveLength(1);
  });

  it("剩餘預算不足一份獎勵時拒絕發點，也不保存回答", async () => {
    const id = await publishedSurvey({ quota: 2, budget: 100 });
    db.prepare("UPDATE campaigns SET budget = 49 WHERE id = ?").run(id);
    expect((await call("GET", taskPath(id))).body.eligibility).toBe("budget-insufficient");
    expect(await call("POST", surveyPath(id), validAnswers)).toMatchObject({
      status: 409, body: { violations: [{ code: "budget-insufficient" }] },
    });
    expect((await points()).body.balance).toBe(0);
    expect(countResponses(id)).toBe(0);
    const admin = await records(id);
    expect(admin.body).toMatchObject({
      grants: [], verifications: [{ reason: "budget-insufficient" }],
    });
    expect(storedResponseId(admin.body.verifications[0].id)).toBeNull();
  });

  it("SQLite 部分唯一索引拒絕同一會員與活動的第二筆成功發點", async () => {
    const id = await publishedSurvey();
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    const original = (await records(id)).body.grants[0];
    expect(() => db.prepare(
      `INSERT INTO point_transactions (id, member_id, campaign_id, source_kind, source_id, delta, at)
       VALUES ('duplicate-grant', 'demo-member', ?, 'task-grant', 'some-other-source', 1, ?)`,
    ).run(id, original.at)).toThrow(/UNIQUE constraint failed: point_transactions.member_id, point_transactions.campaign_id/);
    expect((await points()).body.balance).toBe(50);
  });

  it("台帳支援兌換來源的負整數異動，餘額由同一本台帳取得", async () => {
    const id = await publishedSurvey();
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    db.prepare(
      `INSERT INTO point_transactions (id, member_id, source_kind, source_id, delta, at)
       VALUES ('demo-debit', 'demo-member', 'redemption', 'fixture-redemption', -20, '2027-01-01T00:00:00')`,
    ).run();
    const wallet = (await points()).body;
    expect(wallet.balance).toBe(30);
    expect(wallet.transactions).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceKind: "redemption", delta: -20, campaignId: null }),
    ]));
    expect((await records(id)).body.grants).toHaveLength(1);
  });

  it("點數寫入失敗會回滾問卷和通過紀錄，移除故障後可重試", async () => {
    const id = await publishedSurvey();
    db.exec(`CREATE TEMP TRIGGER test_fail_grant BEFORE INSERT ON point_transactions
             BEGIN SELECT RAISE(ABORT, 'test grant failure'); END`);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(500);
    } finally {
      log.mockRestore();
    }
    expect(countResponses(id)).toBe(0);
    expect((await records(id)).body).toEqual({ verifications: [], grants: [] });
    expect((await points()).body).toEqual({ balance: 0, transactions: [] });
    db.exec("DROP TRIGGER test_fail_grant");
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
  });

  it("有效問卷資料只能讀到回覆、活動、題目快照、模擬答案與紀錄時間", async () => {
    const id = await publishedSurvey({ templateFields: { questions: [" ", "  你想試喝冬季新品嗎？  "] } });
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    expect((await call("POST", surveyPath(id), { answers: [] })).status).toBe(409);
    const rows = db.prepare("SELECT * FROM survey_responses WHERE campaign_id = ?").all(id);
    expect(rows).toEqual([{
      id: expect.any(String), campaign_id: id,
      questions: JSON.stringify(["你想試喝冬季新品嗎？"]),
      answers: JSON.stringify(["我會想試試看"]),
      at: expect.any(String),
    }]);
    expect(JSON.stringify(rows)).not.toContain("demo-member");
  });

  it("重建示範資料可清理舊問卷與台帳並恢復固定會員", async () => {
    const id = await publishedSurvey();
    expect((await call("POST", surveyPath(id), validAnswers)).status).toBe(201);
    seedDemo(db);
    expect((await points()).body).toEqual({ balance: 0, transactions: [] });
    expect(countResponses(id)).toBe(0);
    expect((await call("POST", surveyPath("campaign-wheatfield-demo"), validAnswers)).status).toBe(201);
  });
});

it("migration 003 升級 v2 並保留原始活動、模板與活動紀錄", async () => {
  const legacy = new Database(":memory:");
  try {
    legacy.pragma("foreign_keys = ON");
    for (const filename of ["001_init.sql", "002_categories.sql"]) {
      legacy.exec(readFileSync(new URL(`./migrations/${filename}`, import.meta.url), "utf8"));
    }
    legacy.pragma("user_version = 2");
    legacy.exec(`INSERT INTO settings (key, value) VALUES ('display_time', '2026-12-20T10:00');
      INSERT INTO brands (id, name, category_id) VALUES ('legacy-brand', '舊版品牌', 'coffee');
      INSERT INTO campaigns (id, status, name, brand_id, template_id, template_fields, created_at, updated_at)
      VALUES ('legacy-campaign', 'draft', '既有活動', 'legacy-brand', 'survey', '{"questions":["既有題目"]}', 'at', 'at');
      INSERT INTO campaign_log (campaign_id, at, actor, action) VALUES ('legacy-campaign', 'at', '舊版操作者', 'create');`);
    migrateDatabase(legacy);
    migrateDatabase(legacy);
    const upgraded = createApp(legacy);
    expect(legacy.pragma("user_version", { simple: true })).toBe(3);
    expect(legacy.pragma("foreign_key_check")).toEqual([]);
    const campaign = await (await upgraded.request("/api/admin/campaigns/legacy-campaign")).json();
    expect(campaign).toMatchObject({
      campaign: { name: "既有活動", brandId: "legacy-brand", templateFields: { questions: ["既有題目"] } },
      log: [{ actor: "舊版操作者", action: "create" }],
    });
    expect(await (await upgraded.request("/api/member/points")).json()).toEqual({ balance: 0, transactions: [] });
  } finally {
    legacy.close();
  }
});

describe("指定消費候選 API（記憶體測試表）", () => {
  const purchaseDraft = { templateId: "purchase", templateFields: { minSpend: 150 }, reward: 30, budget: 3000 };
  const insertPos = (id: string, memberId = "demo-member", amountNtd = 180) =>
    db.prepare("INSERT INTO pos_transactions VALUES (?, ?, 'brand-cloudbean', 'store-cloudbean-xinyi', ?, '2026-12-20T09:30', 'completed')")
      .run(id, memberId, amountNtd);
  const post = (campaignId: string, transactionId = "pos-good") =>
    call("POST", `${taskPath(campaignId)}/purchase`, { transactionId });
  async function publish(overrides: Record<string, unknown> = {}) {
    const id = await createDraft({ ...purchaseDraft, ...overrides });
    expect((await act(id, "submit")).status).toBe(200);
    expect((await act(id, "approve-and-publish")).status).toBe(200);
    return id;
  }

  beforeEach(() => {
    // Candidate fixture. Production migrations stay at version 3.
    db.exec(`CREATE TABLE pos_transactions (
      id TEXT PRIMARY KEY, member_id TEXT, brand_id TEXT, store_id TEXT,
      amount_ntd INTEGER, occurred_at TEXT, state TEXT
    )`);
    db.prepare("INSERT INTO members (id) VALUES ('demo-other')").run();
    insertPos("pos-good");
    insertPos("pos-low", "demo-member", 100);
    insertPos("pos-other", "demo-other");
  });

  it("只列目前會員的交易，成功後會員與管理端讀取同一筆發點", async () => {
    const id = await publish();
    const detail = await call("GET", taskPath(id));
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ kind: "purchase", minSpend: 150, balance: 0 });
    expect(detail.body.transactions.map((row: { id: string }) => row.id).sort()).toEqual(["pos-good", "pos-low"]);
    const grant = await post(id);
    expect(grant.status).toBe(201);
    expect(grant.body).toMatchObject({
      balance: 30, transaction: { sourceKind: "task-grant", sourceId: "pos-transaction:pos-good", delta: 30 },
    });
    expect((await call("GET", taskPath(id))).body.transactions).toContainEqual(expect.objectContaining({ id: "pos-good", used: true }));
    expect((await call("GET", "/api/member/points")).body).toMatchObject({ balance: 30 });
    const records = await call("GET", `/api/admin/campaigns/${id}/task-records`);
    expect(records.body.verifications).toEqual([expect.objectContaining({ result: "passed", templateId: "purchase" })]);
    expect(records.body.grants).toEqual([expect.objectContaining({ id: grant.body.transaction.id, delta: 30 })]);
  });

  it.each(["pos-other", "missing"])("交易 %s 不可查用且拒絕原因相同", async (transactionId) => {
    const id = await publish();
    const rejected = await post(id, transactionId);
    expect(rejected.status).toBe(404);
    expect(rejected.body.violations[0].code).toBe("purchase-not-found");
    expect((await call("GET", "/api/member/points")).body.balance).toBe(0);
  });

  it("只接受交易 ID，拒絕會員、金額與獎勵欄位", async () => {
    const id = await publish();
    const result = await call("POST", `${taskPath(id)}/purchase`, {
      transactionId: "pos-good", memberId: "demo-other", amountNtd: 500, reward: 500,
    });
    expect(result.status).toBe(422);
    expect((await call("GET", "/api/member/points")).body.balance).toBe(0);
  });

  it("金額不足不消耗交易，可轉至門檻較低的活動成功發點", async () => {
    const first = await publish();
    const rejected = await post(first, "pos-low");
    expect(rejected.status).toBe(409);
    expect(rejected.body.violations[0].code).toBe("purchase-spend-insufficient");
    expect((await call("GET", `/api/admin/campaigns/${first}/task-records`)).body.verifications)
      .toEqual([expect.objectContaining({ result: "rejected", reason: "purchase-spend-insufficient" })]);
    expect((await call("GET", "/api/member/points")).body.balance).toBe(0);
    expect((await post(await publish({ templateFields: { minSpend: 100 } }), "pos-low")).status).toBe(201);
  });

  it("同會員活動單次領取，POS 交易跨活動也只發點一次", async () => {
    const first = await publish();
    const second = await publish();
    insertPos("pos-another");
    expect((await post(first)).status).toBe(201);
    expect((await post(first, "pos-another")).body.violations[0].code).toBe("already-claimed");
    expect((await post(second)).body.violations[0].code).toBe("purchase-already-used");
    expect((await call("GET", "/api/member/points")).body.balance).toBe(30);
  });

  it.each([
    [{ quota: 1, budget: 60 }, "quota-exhausted"],
    [{ quota: 2, budget: 60 }, "budget-insufficient"],
  ] as const)("拒絕超發 %s", async (limits, reason) => {
    const id = await publish(limits);
    expect((await post(id)).status).toBe(201);
    if (reason === "budget-insufficient") db.prepare("UPDATE campaigns SET budget = 30 WHERE id = ?").run(id);
    const secondApp = createApp(db, "demo-other");
    const response = await secondApp.request(`${taskPath(id)}/purchase`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ transactionId: "pos-other" }),
    });
    expect(response.status).toBe(409);
    expect((await response.json()).violations[0].code).toBe(reason);
  });

  it.each([
    ["brand_id = 'brand-wheatfield'", "purchase-brand-mismatch"],
    ["store_id = 'store-cloudbean-daan'", "purchase-store-mismatch"],
    ["state = 'voided'", "purchase-not-completed"],
    ["state = 'refunded'", "purchase-not-completed"],
    ["occurred_at = '2026-12-19T23:59'", "purchase-outside-period"],
    ["occurred_at = '2026-12-20T10:01'", "purchase-future"],
  ] as const)("證據不符不發點（%s）", async (change, reason) => {
    const id = await publish();
    db.exec(`UPDATE pos_transactions SET ${change} WHERE id = 'pos-good'`);
    const result = await post(id);
    expect(result.status).toBe(409);
    expect(result.body.violations[0].code).toBe(reason);
    expect((await call("GET", "/api/member/points")).body.balance).toBe(0);
  });

  it("活動結束後不發點", async () => {
    const id = await publish();
    db.prepare("UPDATE settings SET value = '2027-02-01T10:00' WHERE key = 'display_time'").run();
    expect((await post(id)).body.violations[0].code).toBe("inactive");
  });

  it("寫入台帳失敗時回滾驗證，不消耗交易", async () => {
    const id = await publish();
    db.exec(`CREATE TRIGGER fail_pos_grant BEFORE INSERT ON point_transactions
      WHEN NEW.source_id = 'pos-transaction:pos-good'
      BEGIN SELECT RAISE(ABORT, 'test write failure'); END`);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await post(id)).status).toBe(500);
    } finally {
      consoleError.mockRestore();
    }
    const records = (await call("GET", `/api/admin/campaigns/${id}/task-records`)).body;
    expect(records).toEqual({ verifications: [], grants: [] });
    expect((await call("GET", "/api/member/points")).body.balance).toBe(0);
    db.exec("DROP TRIGGER fail_pos_grant");
    expect((await post(id)).status).toBe(201);
  });
});
