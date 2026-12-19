import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";

type App = ReturnType<typeof createApp>;
let app: App;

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
  templateFields: { questions: ["你最想喝哪款冬季新品？"] },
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
  const db = openDatabase(":memory:");
  seedDemo(db);
  app = createApp(db);
});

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
