import type { Db } from "./db";
import { DEMO_MEMBER_ID } from "./members";
import { wallClock } from "./settings";

type Hours = ({ open: string; close: string } | null)[];
const everyDay = (open: string, close: string): Hours => Array.from({ length: 7 }, () => ({ open, close }));

export const DEMO_DISPLAY_TIME = "2026-12-20T10:00";

/** 清空並建立示範資料：虛構咖啡品牌、烘焙品牌及其門市。品牌類別由 migration 建立。 */
export function seedDemo(db: Db): void {
  db.transaction(() => {
    for (const table of [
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
      "campaign_stores",
      "campaigns",
      "stores",
      "products",
      "audiences",
      "brands",
      "settings",
    ]) {
      db.prepare(`DELETE FROM ${table}`).run();
    }

    db.prepare("INSERT INTO members (id) VALUES (?)").run(DEMO_MEMBER_ID);
    db.prepare("INSERT INTO settings (key, value) VALUES ('display_time', ?)").run(DEMO_DISPLAY_TIME);

    const brand = db.prepare("INSERT INTO brands (id, name, category_id, description) VALUES (?, ?, ?, ?)");
    brand.run("brand-cloudbean", "雲豆咖啡", "coffee", "以淺焙單品與季節特調為主的虛構咖啡品牌，僅供展示。");
    brand.run("brand-wheatfield", "麥穗烘焙所", "bakery", "主打天然酵母麵包的虛構烘焙品牌，僅供展示。");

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
      "campaign-wheatfield-demo", "published", "酸種麵包品嚐問卷", "brand-wheatfield", "survey",
      JSON.stringify({ questions: ["你想試吃酸種麵包嗎？"] }), "分享你的試吃意願，完成送 30 點",
      "2026-12-01", "2027-01-15", 30, 200, 6000, "task-center-top", now, now,
    );
    campaign.run(
      "campaign-cloudbean-survey", "draft", "雲豆咖啡新品問卷", "brand-cloudbean", "survey",
      JSON.stringify({ questions: ["你想試喝季節新品嗎？"], openQuestions: ["你對雲豆咖啡的季節新品有什麼想法或建議？"] }), "完成問卷送 50 點",
      "2026-12-20", "2027-01-01", 50, 10, 500, "home-featured", now, now,
    );
    const linkStore = db.prepare("INSERT INTO campaign_stores (campaign_id, store_id) VALUES (?, ?)");
    linkStore.run("campaign-wheatfield-demo", "store-wheatfield-zhongshan");
    linkStore.run("campaign-cloudbean-survey", "store-cloudbean-xinyi");
    const log = db.prepare("INSERT INTO campaign_log (campaign_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)");
    log.run("campaign-wheatfield-demo", now, "示範資料", "approve-and-publish", "由 seed 建立");
    log.run("campaign-cloudbean-survey", now, "示範資料", "create", "由 seed 建立");

    const purchaseId = "campaign-cloudbean-purchase";
    campaign.run(
      purchaseId, "draft", "雲豆咖啡指定消費任務", "brand-cloudbean", "purchase",
      JSON.stringify({ minSpend: 150 }), "於信義店消費滿 NT$150，驗證模擬 POS 交易可獲得 30 點",
      "2026-12-20", "2027-01-01", 30, 10, 300, "task-center-top", now, now,
    );
    linkStore.run(purchaseId, "store-cloudbean-xinyi");
    log.run(purchaseId, now, "示範資料", "create", "由 seed 建立");

    // 模擬的、已去識別化的問卷文字回覆，只用來展示摘要與原文回查，不對應任何會員、驗證或發點。
    const surveyQuestions = JSON.stringify(["你想試喝季節新品嗎？", "你對雲豆咖啡的季節新品有什麼想法或建議？"]);
    const insertResponse = db.prepare(
      "INSERT INTO survey_responses (id, campaign_id, questions, answers, at) VALUES (?, ?, ?, ?, ?)",
    );
    [
      ["我會想試試看", "季節限定的口味很吸引人，希望每季都有新品。"],
      ["我會想試試看", "燕麥拿鐵味道很順口，新品如果偏甜一點會更好。"],
      ["我想再了解", "價格如果太貴就不太會買，希望有優惠折扣。"],
      ["我會想試試看", "想要有環保杯優惠，包裝也希望減塑。"],
      ["我想再了解", "門市尖峰時段要排隊很久，希望新品不要增加等候時間。"],
      ["目前沒有興趣", "咖啡太酸我不喜歡，口味可以再柔和一些。"],
      ["我會想試試看", "用點數折抵新品的優惠很好，會想多試幾次。"],
      ["我想再了解", "想先知道新品的成分與熱量。"],
    ].forEach((answers, i) => {
      insertResponse.run(`demo-response-${i + 1}`, "campaign-cloudbean-survey", surveyQuestions,
        JSON.stringify(answers), `2026-12-1${i}T09:00:00`);
    });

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
  })();
}
