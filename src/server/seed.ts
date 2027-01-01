import { createHash } from "node:crypto";
import type { Db } from "./db";
import { DEMO_OPENING_SOURCE, TASK_GRANT_SOURCE } from "../shared/points";
import { DEMO_FRIEND_ID, DEMO_MEMBER_ID, demoMembers } from "../shared/members";
import { ensureDemoAccounts } from "./accounts";
import { appendPointTransaction } from "./points";
import { wallClock } from "./settings";

type Hours = ({ open: string; close: string } | null)[];
const everyDay = (open: string, close: string): Hours => Array.from({ length: 7 }, () => ({ open, close }));

export const DEMO_DISPLAY_TIME = "2026-12-20T10:00";

/**
 * 清空並建立示範資料：虛構的咖啡、烘焙、飲料、餐飲與生活零售品牌及其門市。品牌類別由 migration 建立。
 *
 * 改這裡的資料時，一併檢查：
 * - 搜尋比較題庫（src/server/comparison.ts）的人工標註：新門市或兌換項目落在題庫的位置附近，可能讓答案改變。
 *   app.test.ts「示範資料與已提交的驗收報告一致」會擋下來。
 * - app.test.ts 與 e2e/ 裡依示範資料寫的數量與名稱（品牌、POS 交易、兌換項目）。
 * - docs/delivery.md 的示範品牌表，以及畫面有變時用 npm run e2e:evidence 更新驗收截圖。
 */
export function seedDemo(db: Db): void {
  db.transaction(() => {
    for (const table of [
      "notification_reads",
      "daily_check_ins",
      "ticket_gifts",
      "ticket_uses",
      "ticket_stores",
      "tickets",
      "redemptions",
      "redemption_item_stores",
      "redemption_items",
      "point_transactions",
      "task_verifications",
      "survey_responses",
      "pos_transactions",
      "member_interests",
      "members",
      "campaign_log",
      "campaign_sources",
      "operation_log",
      "system_issues",
      "campaign_stores",
      "campaigns",
      "stores",
      "products",
      "audiences",
      "brands",
      "images",
      "settings",
      "admin_sessions",
      "admin_accounts",
    ]) {
      db.prepare(`DELETE FROM ${table}`).run();
    }

    for (const { id, birthMonth } of demoMembers) db.prepare("INSERT INTO members (id, birth_month) VALUES (?, ?)").run(id, birthMonth);
    ensureDemoAccounts(db);
    db.prepare("INSERT INTO settings (key, value) VALUES ('display_time', ?)").run(DEMO_DISPLAY_TIME);
    // 小樂一開始就有點數，用來示範兌換助理的點數組合；小安從 0 點開始走累點主線
    appendPointTransaction(db, {
      memberId: DEMO_FRIEND_ID, campaignId: null, sourceKind: DEMO_OPENING_SOURCE, sourceId: DEMO_FRIEND_ID, delta: 200, at: wallClock(),
    });

    const brand = db.prepare("INSERT INTO brands (id, name, category_id, description) VALUES (?, ?, ?, ?)");
    brand.run("brand-cloudbean", "雲豆咖啡", "coffee", "以淺焙單品與季節特調為主的虛構咖啡品牌，僅供展示。");
    brand.run("brand-wheatfield", "麥穗烘焙所", "bakery", "主打天然酵母麵包的虛構烘焙品牌，僅供展示。");
    db.prepare("UPDATE brands SET voice = ? WHERE id = ?").run("溫暖、口語，像熟識的咖啡師在說話；不用誇張的形容詞。", "brand-cloudbean");

    const product = db.prepare("INSERT INTO products (id, brand_id, name, description) VALUES (?, ?, ?, ?)");
    product.run("product-cloudbean-latte", "brand-cloudbean", "燕麥拿鐵", "以燕麥奶製作的招牌拿鐵");
    product.run("product-cloudbean-beans", "brand-cloudbean", "季節單品豆", "每季更換的淺焙咖啡豆");
    product.run("product-wheatfield-sourdough", "brand-wheatfield", "鄉村酸種麵包", "長時間發酵的酸種麵包");

    const audience = db.prepare("INSERT INTO audiences (id, name, description) VALUES (?, ?, ?)");
    audience.run("audience-office", "上班族咖啡愛好者", "平日早上購買外帶咖啡的上班族");
    audience.run("audience-students", "學生族群", "重視優惠、常在下午時段消費");

    const store = db.prepare(
      "INSERT INTO stores (id, brand_id, name, address, lat, lng, hours) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    store.run("store-cloudbean-xinyi", "brand-cloudbean", "雲豆咖啡 信義店", "台北市信義區松仁路 100 號",
      25.0375, 121.5683, JSON.stringify(everyDay("07:30", "20:00")));
    const daanHours = everyDay("09:00", "18:00");
    daanHours[1] = null; // 週一公休
    store.run("store-cloudbean-daan", "brand-cloudbean", "雲豆咖啡 大安店", "台北市大安區復興南路一段 200 號",
      25.0330, 121.5436, JSON.stringify(daanHours));
    store.run("store-wheatfield-zhongshan", "brand-wheatfield", "麥穗烘焙所 中山店", "台北市中山區南京東路二段 50 號",
      25.0522, 121.5320, JSON.stringify(everyDay("08:00", "21:00")));

    const offer = db.prepare(
      `INSERT INTO redemption_items (id, product_id, kind, title, point_cost, featured_rank, ticket_expires_on)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    offer.run("redemption-cloudbean-latte", "product-cloudbean-latte", "coupon", "雲豆咖啡燕麥拿鐵兌換券",
      40, 1, "2027-01-31");
    offer.run("redemption-cloudbean-beans", "product-cloudbean-beans", "product", "雲豆咖啡季節單品豆",
      60, null, "2027-01-31");
    const offerStore = db.prepare("INSERT INTO redemption_item_stores (item_id, store_id) VALUES (?, ?)");
    offerStore.run("redemption-cloudbean-latte", "store-cloudbean-xinyi");
    offerStore.run("redemption-cloudbean-latte", "store-cloudbean-daan");
    offerStore.run("redemption-cloudbean-beans", "store-cloudbean-xinyi");

    // 保留已發布的烘焙活動，並提供雲豆咖啡草稿走完整送審及累點流程。
    const now = wallClock();
    const campaign = db.prepare(
      `INSERT INTO campaigns (id, status, name, brand_id, template_id, template_fields, copy, start_date, end_date,
         reward, quota, budget, placement, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    campaign.run(
      "campaign-wheatfield-demo", "published", "酸種麵包品嚐", "brand-wheatfield", "survey",
      JSON.stringify({ questions: ["你想試吃酸種麵包嗎？"] }), "分享你的試吃意願",
      "2026-12-01", "2027-01-15", 30, 200, 6000, "task-center-top", now, now,
    );
    db.prepare("UPDATE campaigns SET giveaway_name = ?, giveaway_quantity = ?, giveaway_pickup = ? WHERE id = ?")
      .run("酸種麵包試吃包", 100, "到中山店出示完成畫面領取，送完為止", "campaign-wheatfield-demo");
    campaign.run(
      "campaign-cloudbean-survey", "draft", "雲豆咖啡新品", "brand-cloudbean", "survey",
      JSON.stringify({ questions: ["你想試喝季節新品嗎？"], openQuestions: ["你對季節新品有什麼建議？"] }), "完成問卷送 50 點",
      "2026-12-20", "2027-01-01", 50, 10, 500, null, now, now,
    );
    const linkStore = db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, ?)");
    linkStore.run("campaign-wheatfield-demo", "store-wheatfield-zhongshan");
    linkStore.run("campaign-cloudbean-survey", "store-cloudbean-xinyi");
    const log = db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)");
    log.run("campaign-wheatfield-demo", now, "系統", "approve-and-publish", "系統示範資料");
    log.run("campaign-cloudbean-survey", now, "系統", "create", "系統示範資料");

    const purchaseId = "campaign-cloudbean-purchase";
    campaign.run(
      purchaseId, "draft", "雲豆咖啡門市消費", "brand-cloudbean", "purchase",
      JSON.stringify({ minSpend: 150 }), "於信義店消費滿 NT$150",
      "2026-12-20", "2027-01-01", 30, 10, 300, "task-center-top", now, now,
    );
    linkStore.run(purchaseId, "store-cloudbean-xinyi");
    log.run(purchaseId, now, "系統", "create", "系統示範資料");

    seedAutumnSurvey(db, now);
    seedMoreMerchants(db, now);

    seedStickinessTasks(db, now);
    seedCheckIns(db, now);

    const otherMember = "demo-pos-other";
    db.prepare("INSERT INTO members (id) VALUES (?)").run(otherMember);
    const pos = db.prepare(
      `INSERT INTO pos_transactions (id, member_id, brand_id, store_id, amount_ntd, occurred_at, state)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const brandId = "brand-cloudbean";
    const xinyi = "store-cloudbean-xinyi";
    pos.run("demo-pos-180", DEMO_MEMBER_ID, brandId, xinyi, 180, "2026-12-20T09:30", "completed");
    pos.run("demo-pos-100", DEMO_MEMBER_ID, brandId, xinyi, 100, "2026-12-20T09:40", "completed");
    pos.run("demo-pos-daan", DEMO_MEMBER_ID, brandId, "store-cloudbean-daan", 180, "2026-12-20T09:35", "completed");
    pos.run("demo-pos-other", otherMember, brandId, xinyi, 180, "2026-12-20T09:20", "completed");
    pos.run("demo-pos-voided", DEMO_MEMBER_ID, brandId, xinyi, 180, "2026-12-20T09:10", "voided");
    pos.run("demo-pos-refunded", DEMO_MEMBER_ID, brandId, xinyi, 180, "2026-12-20T09:15", "refunded");
    pos.run("demo-pos-haoshi", DEMO_MEMBER_ID, "brand-haoshi", "store-haoshi-neihu", 150, "2026-12-20T09:50", "completed");
    pos.run("demo-pos-wheatfield", DEMO_MEMBER_ID, "brand-wheatfield", "store-wheatfield-zhongshan", 120, "2026-12-20T09:52", "completed");
    pos.run("demo-pos-sunnytea", DEMO_MEMBER_ID, "brand-sunnytea", "store-sunnytea-shilin", 75, "2026-12-20T09:54", "completed");
    pos.run("demo-pos-dailypick", DEMO_MEMBER_ID, "brand-dailypick", "store-dailypick-nangang", 260, "2026-12-20T09:56", "completed");
    // 離峰消費：12/17 是星期四下午；好久不見：上次在日日選物消費是 10 月
    pos.run("demo-pos-sunnytea-offpeak", DEMO_MEMBER_ID, "brand-sunnytea", "store-sunnytea-shilin", 90, "2026-12-17T15:10", "completed");
    pos.run("demo-pos-dailypick-october", DEMO_MEMBER_ID, "brand-dailypick", "store-dailypick-nangang", 180, "2026-10-20T19:00", "completed");
    pos.run("demo-pos-dailypick-return", DEMO_MEMBER_ID, "brand-dailypick", "store-dailypick-nangang", 320, "2026-12-18T19:20", "completed");
  })();
}

/** 離峰消費、好久不見、用券回饋、好友同享各一個已發布的活動，以及一個已排程的活動 */
function seedStickinessTasks(db: Db, now: string) {
  const campaign = db.prepare(
    `INSERT INTO campaigns (id, status, name, brand_id, template_id, template_fields, copy, publish_date, start_date, end_date,
       reward, quota, budget, placement, created_at, updated_at)
     VALUES (@id, 'published', @name, @brandId, @templateId, @fields, @copy, @publishDate, @startDate, '2027-01-31',
       @reward, @quota, @budget, 'task-center-top', @now, @now)`,
  );
  for (const { storeId, ...c } of [
    { id: "campaign-sunnytea-off-peak", name: "晴茶飲平日午茶", brandId: "brand-sunnytea", templateId: "off-peak",
      fields: { minSpend: 60, days: [1, 2, 3, 4, 5], from: "14:00", to: "17:00" }, copy: "平日下午來杯茶",
      reward: 25, quota: 200, budget: 5000, storeId: "store-sunnytea-shilin" },
    { id: "campaign-dailypick-win-back", name: "日日選物好久不見", brandId: "brand-dailypick", templateId: "win-back",
      fields: { minSpend: 200, inactiveDays: 30 }, copy: "好一陣子沒見，回來逛逛",
      reward: 50, quota: 100, budget: 5000, storeId: "store-dailypick-nangang" },
    { id: "campaign-haoshi-ticket-use", name: "好食堂用券回饋", brandId: "brand-haoshi", templateId: "ticket-use",
      fields: {}, copy: "用掉票券，再拿點數",
      reward: 10, quota: 200, budget: 2000, storeId: "store-haoshi-neihu" },
    { id: "campaign-sunnytea-gift-share", name: "晴茶飲請好友喝茶", brandId: "brand-sunnytea", templateId: "gift-share",
      fields: {}, copy: "送好友一杯茶",
      reward: 10, quota: 200, budget: 2000, storeId: "store-sunnytea-shilin" },
    { id: "campaign-wheatfield-new-year", name: "麥穗烘焙所新年早餐", brandId: "brand-wheatfield", templateId: "off-peak",
      fields: { minSpend: 80, days: [1, 2, 3, 4, 5, 6, 0], from: "08:00", to: "10:30" }, copy: "新年第一份早餐",
      reward: 30, quota: 100, budget: 3000, storeId: "store-wheatfield-zhongshan", publishDate: "2026-12-28", startDate: "2027-01-01" },
  ]) {
    campaign.run({ publishDate: null, startDate: "2026-12-10", ...c, fields: JSON.stringify(c.fields), now });
    db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, ?)").run(c.id, storeId);
    db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, '系統', 'approve-and-publish', '系統示範資料')").run(c.id, now);
  }
}

/** 小安已簽到 6 天，展示當天再簽到一次就集滿 */
function seedCheckIns(db: Db, now: string): void {
  const insert = db.prepare("INSERT INTO daily_check_ins (member_id, date, at) VALUES (?, ?, ?)");
  for (const day of ["11", "13", "14", "16", "17", "19"]) insert.run(DEMO_MEMBER_ID, `2026-12-${day}`, now);
}

/** 已結束的雲豆咖啡問卷：18 位模擬會員的去識別化回覆，供問卷摘要與原文回查（#9）示範 */
const autumnReplies: [choice: string, text: string][] = [
  ["我會想試試看", "楓糖拿鐵太甜了，希望可以選半糖。"],
  ["我會想試試看", "很喜歡桂花烏龍拿鐵的香氣，希望延長供應。"],
  ["我想再了解", "一杯 150 元有點貴，希望會員有優惠。"],
  ["我會想試試看", "希望秋季飲品也能換成燕麥奶。"],
  ["我想再了解", "早上排隊等了快十分鐘，外帶可以再快一點。"],
  ["我會想試試看", "甜度剛好，栗子風味很香。"],
  ["我會想試試看", "有新品可以打 0912-345-678 通知我。"],
  ["我想再了解", "價格比連鎖店高，但品質不錯。"],
  ["我會想試試看", "黑糖燕麥拿鐵太甜，燕麥奶的味道很好。"],
  ["目前沒有興趣", "希望能用紙吸管或鼓勵自備杯。"],
  ["我會想試試看", "南瓜拿鐵很好喝，明年還想再喝。"],
  ["目前沒有興趣", "假日人很多，等飲料等很久。"],
  ["我會想試試看", "糖漿可以少一點，喝完有點膩。"],
  ["我會想試試看", "希望有豆奶或其他植物奶。"],
  ["我想再了解", "杯套很好看，但希望改成環保材質。"],
  ["我會想試試看", "店員很親切，服務很好。"],
  ["目前沒有興趣", "如果有買一送一的優惠會更常來。"],
  ["我想再了解", "飲料搭配點心可以便宜一點嗎？"],
];

function seedAutumnSurvey(db: Db, now: string) {
  const id = "campaign-cloudbean-autumn-survey";
  const questions = ["你會想再喝到秋季限定飲品嗎？", "你對這次的秋季飲品有什麼想法？"];
  const reward = 20;
  db.prepare(
    `INSERT INTO campaigns (id, status, name, brand_id, template_id, template_fields, copy, start_date, end_date,
       reward, quota, budget, placement, created_at, updated_at)
     VALUES (?, 'published', ?, 'brand-cloudbean', 'survey', ?, ?, '2026-10-01', '2026-11-30', ?, 100, 2000, 'task-center-top', ?, ?)`,
  ).run(id, "雲豆咖啡秋季飲品回饋",
    JSON.stringify({ questions: [questions[0]], openQuestions: [questions[1]] }),
    "分享你對秋季飲品的想法", reward, now, now);
  db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, 'store-cloudbean-xinyi')").run(id);
  db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, '系統', 'approve-and-publish', '系統示範資料')")
    .run(id, now);

  const member = db.prepare("INSERT INTO members (id) VALUES (?)");
  const response = db.prepare("INSERT INTO survey_responses (id, campaign_id, questions, answers, at) VALUES (?, ?, ?, ?, ?)");
  const verification = db.prepare(
    `INSERT INTO task_verifications (member_id, campaign_id, template_id, result, reason, response_id, display_time, at)
     VALUES (?, ?, 'survey', 'passed', NULL, ?, ?, ?)`,
  );
  const grant = db.prepare(
    `INSERT INTO point_transactions (id, member_id, campaign_id, verification_id, source_kind, source_id, delta, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  autumnReplies.forEach(([choice, text], i) => {
    const n = String(i + 1).padStart(2, "0");
    const memberId = `demo-survey-member-${n}`;
    // 回覆編號不能透露是哪位會員或第幾筆：用答案內容雜湊成固定但無關的編號
    const responseId = `demo-response-${createHash("sha256").update(text).digest("hex").slice(0, 12)}`;
    member.run(memberId);
    response.run(responseId, id, JSON.stringify(questions), JSON.stringify([choice, text]), now);
    const { lastInsertRowid } = verification.run(memberId, id, responseId, `2026-11-${n}T12:00`, now);
    grant.run(`demo-autumn-grant-${n}`, memberId, id, lastInsertRowid, TASK_GRANT_SOURCE,
      `verification:${lastInsertRowid}`, reward, now);
  });
}

/**
 * 讓會員端不至於空蕩的示範商家：飲料、餐飲、生活零售、美妝、汽車各一個品牌，活動已發布。
 * 會員可以完成問卷或指定消費累點，再兌換這些品牌的票券。
 * 門市放在士林、內湖、南港、文山，刻意在搜尋比較（#7）題庫的範圍外，題庫的標註與驗收結果才不會因此改變。
 */
function seedMoreMerchants(db: Db, now: string) {
  const brand = db.prepare("INSERT INTO brands (id, name, category_id, description) VALUES (?, ?, ?, ?)");
  const product = db.prepare("INSERT INTO products (id, brand_id, name, description) VALUES (?, ?, ?, ?)");
  const store = db.prepare("INSERT INTO stores (id, brand_id, name, address, lat, lng, hours) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const offer = db.prepare(
    `INSERT INTO redemption_items (id, product_id, kind, title, point_cost, featured_rank, ticket_expires_on)
     VALUES (?, ?, ?, ?, ?, NULL, '2027-01-31')`,
  );
  const offerStore = db.prepare("INSERT INTO redemption_item_stores (item_id, store_id) VALUES (?, ?)");
  const campaign = db.prepare(
    `INSERT INTO campaigns (id, status, name, brand_id, template_id, template_fields, copy, start_date, end_date,
       reward, quota, budget, placement, created_at, updated_at)
     VALUES (?, 'published', ?, ?, ?, ?, ?, '2026-12-15', '2027-01-31', ?, ?, ?, ?, ?, ?)`,
  );
  const linkStore = db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, ?)");
  const log = db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, '系統', 'approve-and-publish', '系統示範資料')");

  brand.run("brand-sunnytea", "晴茶飲", "drinks", "以台灣茶為基底的虛構手搖飲品牌，僅供展示。");
  product.run("product-sunnytea-milktea", "brand-sunnytea", "珍珠奶茶", "阿薩姆紅茶搭配黑糖珍珠");
  store.run("store-sunnytea-shilin", "brand-sunnytea", "晴茶飲 士林店", "台北市士林區中正路 200 號",
    25.0930, 121.5260, JSON.stringify(everyDay("10:00", "22:00")));
  offer.run("redemption-sunnytea-milktea", "product-sunnytea-milktea", "coupon", "晴茶飲珍珠奶茶兌換券", 30);
  offerStore.run("redemption-sunnytea-milktea", "store-sunnytea-shilin");
  campaign.run("campaign-sunnytea-survey", "晴茶飲冬季新口味", "brand-sunnytea", "survey",
    JSON.stringify({ questions: ["你想喝到冬季限定的桂圓紅棗茶嗎？"], openQuestions: ["你對甜度、溫度或配料有什麼建議？"] }), "投下你的一票",
    30, 300, 9000, null, now, now);
  linkStore.run("campaign-sunnytea-survey", "store-sunnytea-shilin");
  log.run("campaign-sunnytea-survey", now);

  const extra = (id: string, brandId: string, name: string, description: string, kind: string, title: string, points: number, storeId: string) => {
    product.run(`product-${id}`, brandId, name, description);
    offer.run(`redemption-${id}`, `product-${id}`, kind, title, points);
    offerStore.run(`redemption-${id}`, storeId);
  };
  extra("sunnytea-oolong", "brand-sunnytea", "四季春青茶", "無糖的原味清茶", "coupon", "晴茶飲四季春青茶兌換券", 20, "store-sunnytea-shilin");
  extra("sunnytea-wintermelon", "brand-sunnytea", "冬瓜檸檬", "不含咖啡因的冬瓜茶加檸檬汁", "coupon", "晴茶飲冬瓜檸檬兌換券", 25, "store-sunnytea-shilin");

  brand.run("brand-haoshi", "好食堂", "dining", "提供家常便當的虛構餐飲品牌，僅供展示。");
  product.run("product-haoshi-bento", "brand-haoshi", "雞腿便當", "炭烤雞腿搭配三樣時蔬");
  store.run("store-haoshi-neihu", "brand-haoshi", "好食堂 內湖店", "台北市內湖區內湖路一段 300 號",
    25.0830, 121.5680, JSON.stringify(everyDay("11:00", "20:00")));
  offer.run("redemption-haoshi-bento", "product-haoshi-bento", "coupon", "好食堂雞腿便當兌換券", 80);
  offerStore.run("redemption-haoshi-bento", "store-haoshi-neihu");
  campaign.run("campaign-haoshi-purchase", "好食堂午餐", "brand-haoshi", "purchase",
    JSON.stringify({ minSpend: 120 }), "於好食堂消費滿 NT$120",
    40, 200, 8000, "task-center-top", now, now);
  linkStore.run("campaign-haoshi-purchase", "store-haoshi-neihu");
  log.run("campaign-haoshi-purchase", now);

  extra("haoshi-rice", "brand-haoshi", "滷肉飯", "一碗滷肉飯附半顆滷蛋", "coupon", "好食堂滷肉飯兌換券", 50, "store-haoshi-neihu");
  extra("haoshi-soup", "brand-haoshi", "味噌湯", "豆腐與海帶芽熱湯", "coupon", "好食堂味噌湯兌換券", 15, "store-haoshi-neihu");

  brand.run("brand-dailypick", "日日選物", "retail", "販售環保生活用品的虛構選物店，僅供展示。");
  product.run("product-dailypick-cup", "brand-dailypick", "環保隨行杯", "可重複使用的 350ml 隨行杯");
  store.run("store-dailypick-nangang", "brand-dailypick", "日日選物 南港店", "台北市南港區忠孝東路七段 400 號",
    25.0520, 121.6150, JSON.stringify(everyDay("11:00", "21:00")));
  offer.run("redemption-dailypick-cup", "product-dailypick-cup", "product", "日日選物環保隨行杯", 80);
  offerStore.run("redemption-dailypick-cup", "store-dailypick-nangang");
  campaign.run("campaign-dailypick-survey", "日日選物環保習慣", "brand-dailypick", "survey",
    JSON.stringify({ questions: [{ text: "你平常會自備購物袋或隨行杯嗎？", options: ["每次都會", "偶爾", "很少", "從不"] }], openQuestions: ["有什麼會讓你更願意自備購物袋或隨行杯？"] }), "分享你的環保習慣",
    50, 150, 7500, null, now, now);
  linkStore.run("campaign-dailypick-survey", "store-dailypick-nangang");
  log.run("campaign-dailypick-survey", now);

  extra("dailypick-tote", "brand-dailypick", "棉麻購物袋", "可摺疊收納的購物袋", "product", "日日選物棉麻購物袋", 50, "store-dailypick-nangang");
  extra("dailypick-cutlery", "brand-dailypick", "不鏽鋼餐具組", "筷子、湯匙與收納盒，外食自備", "product", "日日選物不鏽鋼餐具組", 70, "store-dailypick-nangang");
  extra("dailypick-notebook", "brand-dailypick", "再生紙筆記本", "用回收紙製作的 A5 筆記本", "product", "日日選物再生紙筆記本", 40, "store-dailypick-nangang");

  // 美妝與汽車各有一份問卷與一個兌換項目（#76）
  brand.run("brand-muhe", "沐禾日常", "beauty", "以植物成分為主的虛構保養品牌，僅供展示。");
  store.run("store-muhe-wenshan", "brand-muhe", "沐禾日常 文山店", "台北市文山區木柵路一段 150 號",
    24.9880, 121.5560, JSON.stringify(everyDay("11:00", "21:00")));
  extra("muhe-lotion", "brand-muhe", "保濕身體乳", "清爽不黏膩的 300ml 身體乳", "product", "沐禾日常保濕身體乳", 60, "store-muhe-wenshan");

  brand.run("brand-huantu", "緩途車坊", "auto", "提供手工洗車與車內清潔的虛構車坊，僅供展示。");
  store.run("store-huantu-wenshan", "brand-huantu", "緩途車坊 文山店", "台北市文山區興隆路四段 80 號",
    24.9860, 121.5620, JSON.stringify(everyDay("09:00", "18:00")));
  extra("huantu-wash", "brand-huantu", "手工洗車", "一般轎車外觀手工清洗一次", "coupon", "緩途車坊手工洗車兌換券", 90, "store-huantu-wenshan");

  // 每個已發布的品牌都有問卷，晴茶飲、好食堂、日日選物與麥穗烘焙所另有指定消費；指定消費任務的模擬 POS 交易在 seedDemo 建立
  const more = [
    { id: "campaign-wheatfield-purchase", name: "麥穗烘焙所麵包", brandId: "brand-wheatfield", templateId: "purchase",
      fields: { minSpend: 100 }, copy: "於中山店消費滿 NT$100",
      reward: 20, quota: 200, budget: 4000, placement: null, storeId: "store-wheatfield-zhongshan" },
    { id: "campaign-sunnytea-purchase", name: "晴茶飲飲料", brandId: "brand-sunnytea", templateId: "purchase",
      fields: { minSpend: 60 }, copy: "於士林店消費滿 NT$60",
      reward: 15, quota: 300, budget: 4500, placement: "task-center-top", storeId: "store-sunnytea-shilin" },
    { id: "campaign-haoshi-survey", name: "好食堂新菜色", brandId: "brand-haoshi", templateId: "survey",
      fields: { questions: ["你想吃到冬季限定的麻油雞便當嗎？"], openQuestions: ["你最希望我們推出什麼新菜色？"] }, copy: "告訴我們你的口味",
      reward: 30, quota: 200, budget: 6000, placement: null, storeId: "store-haoshi-neihu" },
    { id: "campaign-dailypick-purchase", name: "日日選物購物", brandId: "brand-dailypick", templateId: "purchase",
      fields: { minSpend: 200 }, copy: "於南港店消費滿 NT$200",
      reward: 40, quota: 150, budget: 6000, placement: "task-center-top", storeId: "store-dailypick-nangang" },
    { id: "campaign-muhe-survey", name: "沐禾日常保養習慣", brandId: "brand-muhe", templateId: "survey",
      fields: { questions: [
        { text: "你洗完臉後通常會擦幾樣保養品？", options: ["不擦", "1 樣", "2 到 3 樣", "4 樣以上"] },
        { text: "你挑保養品時最在意什麼？", options: ["保濕", "清爽不黏膩", "味道", "成分單純"] },
      ], openQuestions: ["你希望我們推出什麼樣的保養品？"] }, copy: "聊聊你的保養習慣",
      reward: 25, quota: 200, budget: 5000, placement: null, storeId: "store-muhe-wenshan" },
    { id: "campaign-huantu-survey", name: "緩途車坊洗車習慣", brandId: "brand-huantu", templateId: "survey",
      fields: { questions: [
        { text: "你多久洗一次車？", options: ["每週", "每個月", "髒了才洗", "我沒有開車"] },
        { text: "你通常怎麼洗車？", options: ["自己動手洗", "自助洗車", "送店家洗", "我沒有開車"] },
      ], openQuestions: ["什麼會讓你想試試手工洗車？"] }, copy: "告訴我們你怎麼照顧愛車",
      reward: 20, quota: 200, budget: 4000, placement: null, storeId: "store-huantu-wenshan" },
  ];
  for (const c of more) {
    campaign.run(c.id, c.name, c.brandId, c.templateId, JSON.stringify(c.fields), c.copy,
      c.reward, c.quota, c.budget, c.placement, now, now);
    linkStore.run(c.id, c.storeId);
    log.run(c.id, now);
  }
}
