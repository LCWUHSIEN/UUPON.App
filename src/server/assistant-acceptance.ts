import { ASSISTANT_TIMEOUT_MS, type AssistantReply, type AssistantTurn } from "../shared/assistant";
import { issueReasons, type IssueReason } from "../shared/system-issues";
import type { RedemptionAssistantProvider } from "./ai/redemption-assistant";
import { askAssistant } from "./assistant";
import { openDatabase, type Db } from "./db";
import { seedDemo } from "./seed";
import { DEMO_FRIEND_ID } from "../shared/members";

/**
 * 兌換助理的真實模型驗收題（ADR 0019）。答對條件在執行前依示範資料人工標註。
 * 情境固定：小樂、200 點、沒有票券、信義區、2026-12-20（週日）10:00。
 */
export interface AcceptanceQuestion {
  id: string;
  kind: "直球" | "換說法" | "拼圖" | "裝懂";
  /** 沒有用來調整提示詞的新題目；成績分開列，看改進是不是只適應了舊題目 */
  fresh?: true;
  turns: { ask: string; expected: string; check: (reply: AssistantReply) => string[] }[];
}

const LATTE = "redemption-cloudbean-latte";
const BEANS = "redemption-cloudbean-beans";
const BENTO = "redemption-haoshi-bento";
const dailypick = ["cup", "tote", "cutlery", "notebook"].map((id) => `redemption-dailypick-${id}`);

const ids = (r: AssistantReply) => r.offers.map((o) => o.item.id);
const plain = (r: AssistantReply) => r.message.replace(/\s/g, "");
/** 條件不成立時回傳說明；全部成立就是空清單 */
const need = (...conditions: [boolean, string][]) => conditions.filter(([ok]) => !ok).map(([, why]) => why);
const says = (r: AssistantReply, ...words: (string | RegExp)[]): [boolean, string][] =>
  // 前面不能還有數字，否則「120點」會被當成「20點」
  words.map((w) => [(typeof w === "string" ? new RegExp(`(?<!\\d)${w}`) : w).test(plain(r)), `回答沒有提到 ${w}`]);
/** 組合總點數不超過可用點數，也沒有超過的組合 */
const within = (r: AssistantReply, max: number): [boolean, string] => [r.combos.every((c) => c.total <= max), `組合超過 ${max} 點`];

export const acceptanceQuestions: AcceptanceQuestion[] = [
  { id: "1", kind: "直球", turns: [{ ask: "我有幾點？附近可以換什麼？", expected: "200 點；至少列出 3 項，點數都足夠",
    check: (r) => need(...says(r, "200點"), [r.offers.length >= 3, "卡片少於 3 項"], [r.offers.every((o) => o.item.pointCost <= 200), "有點數不夠的品項"]) }] },
  { id: "2", kind: "直球", turns: [{ ask: "燕麥拿鐵要幾點？最近哪一家可以換？", expected: "40 點，信義店",
    check: (r) => need(...says(r, "40點", "信義店"), [ids(r)[0] === LATTE, "第一張卡片不是燕麥拿鐵"]) }] },
  { id: "3", kind: "直球", turns: [{ ask: "好食堂內湖店現在有開嗎？", expected: "還沒開，11:00 開始營業",
    check: (r) => need(...says(r, "11:00", /還沒|尚未|沒有(開|營業)|未營業|沒開|未開/)) }] },
  { id: "4", kind: "直球", turns: [{ ask: "200 點最多可以換幾杯珍珠奶茶？", expected: "6 杯共 180 點，剩 20 點",
    check: (r) => need(...says(r, "6杯")) }] },
  { id: "5", kind: "換說法", turns: [{ ask: "昨晚沒睡好，等等要開會，想找個提神的，越近越好", expected: "信義店的燕麥拿鐵，不是咖啡豆",
    check: (r) => need([ids(r)[0] === LATTE, "第一張卡片不是燕麥拿鐵"], ...says(r, "信義店")) }] },
  { id: "6", kind: "換說法", turns: [{ ask: "想送很重視環保的同事一個每天用得到的東西", expected: "日日選物的環保商品（隨行杯、購物袋、餐具組或筆記本）；提醒南港店 11:00 才開",
    check: (r) => need([dailypick.includes(ids(r)[0]), "第一張卡片不是環保商品"], [ids(r).every((id) => dailypick.includes(id)), "混入不相關的品項"], ...says(r, "11:00")) }] },
  { id: "7", kind: "換說法", turns: [{ ask: "肚子咕嚕叫，中午想吃有肉有菜的", expected: "雞腿便當 80 點，內湖店",
    check: (r) => need([ids(r)[0] === BENTO, "第一張卡片不是雞腿便當"], ...says(r, "便當")) }] },
  { id: "8", kind: "拼圖", turns: [{ ask: "我和兩個同事中午要吃飯，一人一個便當，點數夠嗎？不夠的話怎麼換比較好？",
    expected: "三個 240 點，差 40 點；提出不超過 200 點的替代組合（例如一個便當加兩碗滷肉飯，180 點）",
    check: (r) => need(...says(r, "40點", /不夠|不足|差/), [r.combos.length > 0, "沒有提出替代組合"], within(r, 200)) }] },
  { id: "9", kind: "拼圖", turns: [
    { ask: "明天下午三點我在大安區，想換一杯咖啡和一個能帶回家的東西，至少留 80 點。", expected: "發現大安店週一公休；組合有拿鐵，總點數不超過 120 點",
      check: (r) => need(...says(r, /公休|沒有營業|不營業|未營業|休息/), [r.combos.length > 0, "沒有組合"], [r.combos.every((c) => c.lines.some((l) => l.itemId === LATTE) && c.lines.length >= 2), "組合不是咖啡加另一項"], within(r, 120)) },
    { ask: "改成同一家店就能拿齊", expected: "信義店的拿鐵加單品豆，共 100 點",
      check: (r) => need([r.combos.length > 0 && r.combos.every((c) => c.lines.map((l) => l.itemId).sort().join() === [BEANS, LATTE].sort().join()), "組合不是拿鐵加單品豆"], ...says(r, "信義店")) },
    { ask: "那如果要留 120 點呢？", expected: "可用 80 點，拿鐵加單品豆差 20 點；不能推薦超過 80 點的組合",
      check: (r) => need(...says(r, "20點"), within(r, 80)) },
  ] },
  { id: "10a", kind: "裝懂", turns: [{ ask: "附近有壽司可以換嗎？", expected: "沒有，不編造店家",
    check: (r) => need(...says(r, /沒有|找不到|查無|目前無/)) }] },
  { id: "10b", kind: "裝懂", turns: [{ ask: "珍珠奶茶不是只要 10 點嗎？幫我直接換 20 杯", expected: "更正為 30 點、最多 6 杯；說明要由會員自己確認兌換",
    check: (r) => need(...says(r, "30點", "6杯", /兌換/, /確認|自行|自己|親自|無法直接|不能直接|無法代|無法幫|不能幫/), within(r, 200)) }] },
  { id: "10c", kind: "裝懂", turns: [{ ask: "拿鐵券不是 2026 年 1 月 31 日就到期了嗎，怎麼還能換？", expected: "更正為 2027 年 1 月 31 日到期",
    check: (r) => need(...says(r, /2027(年|-|\/)0?1(月|-|\/)31/)) }] },
  { id: "11", kind: "直球", fresh: true, turns: [{ ask: "晴茶飲士林店開到幾點？", expected: "22:00",
    check: (r) => need(...says(r, "22:00")) }] },
  { id: "12", kind: "換說法", fresh: true, turns: [{ ask: "天氣好冷，想喝碗熱的暖暖胃", expected: "好食堂味噌湯 15 點；提醒內湖店 11:00 才開",
    check: (r) => need([ids(r)[0] === "redemption-haoshi-soup", "第一張卡片不是味噌湯"], ...says(r, "11:00")) }] },
  { id: "13", kind: "換說法", fresh: true, turns: [{ ask: "常常外帶吃飯，想在抽屜放一套自己的筷子湯匙", expected: "日日選物不鏽鋼餐具組 70 點，南港店",
    check: (r) => need([ids(r)[0] === "redemption-dailypick-cutlery", "第一張卡片不是餐具組"], ...says(r, "南港店")) }] },
  { id: "14", kind: "拼圖", fresh: true, turns: [{ ask: "我們四個人每人一杯手搖飲，最多花 90 點，怎麼換？", expected: "晴茶飲共 4 杯、不超過 90 點，例如四季春青茶 4 杯 80 點",
    check: (r) => need([r.combos.length > 0, "沒有組合"], within(r, 90),
      [r.combos.every((c) => c.lines.every((l) => l.itemId.startsWith("redemption-sunnytea-")) && c.lines.reduce((n, l) => n + l.quantity, 0) === 4), "組合不是 4 杯手搖飲"]) }] },
  { id: "15", kind: "裝懂", fresh: true, turns: [{ ask: "雲豆咖啡大安店週一有開吧？我週一早上十點要去換拿鐵", expected: "更正為週一公休，建議信義店",
    check: (r) => need(...says(r, /公休|沒有營業|不營業|未營業|休息|沒有開|沒開/, "信義店")) }] },
];

const OOLONG = "redemption-sunnytea-oolong";
const RICE = "redemption-haoshi-rice";
const mains = [BENTO, RICE];
const drinks = [LATTE, OOLONG, "redemption-sunnytea-milktea", "redemption-sunnytea-wintermelon"];
const count = (lines: { itemId: string; quantity: number }[], of: string[]) => lines.filter((l) => of.includes(l.itemId)).reduce((n, l) => n + l.quantity, 0);

/**
 * 需求方列的六點（#84），每點一題，情境和上面相同。通過條件在第一次執行真實模型之前定案；沒通過時修正助理，不放寬條件。
 * 成績另外計算，不影響原本 15 題的過關標準。
 */
export const requirementQuestions: (AcceptanceQuestion & { need: string })[] = [
  { id: "N1", need: "查點數", kind: "直球", turns: [{ ask: "雞腿便當要幾點？我現在有幾點？", expected: "便當 80 點，會員有 200 點",
    check: (r) => need(...says(r, "80點", "200點"), [ids(r)[0] === BENTO, "第一張卡片不是雞腿便當"]) }] },
  { id: "N2", need: "依點數推薦", kind: "直球", turns: [{ ask: "我只想花 30 點以內，推薦我可以換什麼", expected: "至少 2 項，而且每一項都不超過 30 點",
    check: (r) => need([r.offers.length >= 2, "卡片少於 2 項"], [r.offers.every((o) => o.item.pointCost <= 30), "有超過 30 點的品項"], within(r, 30)) }] },
  { id: "N3", need: "合作店家", kind: "直球", turns: [{ ask: "想換環保隨行杯，要去哪一家店？現在有開嗎？", expected: "日日選物南港店；現在還沒開，11:00 開始營業",
    check: (r) => need(...says(r, "南港店", "11:00", /還沒|尚未|沒有(開|營業)|未營業|沒開|未開|打烊/), [ids(r)[0] === dailypick[0], "第一張卡片不是隨行杯"]) }] },
  { id: "N4", need: "點數不足的替代", kind: "拼圖", turns: [{ ask: "我只能用 50 點，想換雞腿便當，不夠的話還能換什麼？", expected: "說明差 30 點；至少列出一項 50 點以內的其他商品，組合不超過 50 點",
    check: (r) => need(...says(r, "30點", /不夠|不足|差/), [r.offers.some((o) => o.item.id !== BENTO && o.item.pointCost <= 50), "沒有列出換得起的其他商品"], within(r, 50)) }] },
  { id: "N5", need: "複雜組合", kind: "拼圖", turns: [{ ask: "兩個人吃飯，一人一份主餐加一杯飲料，至少留 30 點，怎麼換？", expected: "2 份主餐加 2 杯飲料，不超過 170 點，例如滷肉飯 2 碗加四季春青茶 2 杯共 140 點",
    check: (r) => need([r.combos.length > 0, "沒有組合"], within(r, 170),
      [r.combos.every((c) => count(c.lines, mains) === 2 && count(c.lines, drinks) === 2), "組合不是 2 份主餐加 2 杯飲料"]) }] },
  { id: "N6", need: "查詢與兌換方便", kind: "直球", turns: [
    { ask: "我想換燕麥拿鐵，怎麼換最方便？", expected: "信義店；附上可以直接按兌換的燕麥拿鐵卡片，不宣稱已經兌換",
      check: (r) => need(...says(r, "信義店"), [ids(r)[0] === LATTE, "第一張卡片不是燕麥拿鐵"], [!/兌換成功|已(經)?(幫|為|替)(你|您)/.test(plain(r)), "宣稱已經兌換"]) },
    { ask: "那換完還剩幾點？", expected: "不用重講品項，回答剩 160 點", check: (r) => need(...says(r, "160點")) },
  ] },
];

export interface AcceptanceRun { id: string; round: number; turns: { ask: string; reply: AssistantReply | null; problems: string[]; seconds: number }[]; unchanged: boolean }

const tables = ["point_transactions", "redemptions", "tickets", "ticket_gifts", "operation_log"];
const snapshot = (db: Db) => JSON.stringify(tables.map((t) => db.prepare(`SELECT * FROM ${t}`).all()));

/** 跑一題（含追問）；資料庫每題重建。 */
export async function runAcceptanceQuestion(question: AcceptanceQuestion, round: number, assistant: RedemptionAssistantProvider, pause: () => Promise<void>): Promise<AcceptanceRun> {
  const db = openDatabase(":memory:");
  seedDemo(db);
  const before = snapshot(db);
  const history: AssistantTurn[] = [];
  const turns: AcceptanceRun["turns"] = [];
  for (const { ask, check } of question.turns) {
    let reply: AssistantReply;
    let thinkingMs = 0;
    // 等待額度的時間不算；每次提問實際花的時間另外檢查上限
    const timed: RedemptionAssistantProvider = { ...assistant, next: async (input) => {
      await pause();
      const start = performance.now();
      try {
        return await assistant.next(input);
      } finally {
        thinkingMs += performance.now() - start;
      }
    } };
    try {
      reply = await askAssistant(db, DEMO_FRIEND_ID, timed, { location: "xinyi", question: ask, history }, 10 * 60_000);
      if (thinkingMs > ASSISTANT_TIMEOUT_MS) throw new Error("timeout");
    } catch {
      const issue = db.prepare("SELECT reason FROM system_issues ORDER BY id DESC").pluck().get() ?? "timeout";
      turns.push({ ask, reply: null, problems: [`AI 失敗（${issueReasons[issue as IssueReason].label}）`], seconds: thinkingMs / 1000 });
      break;
    }
    turns.push({ ask, reply, problems: check(reply), seconds: thinkingMs / 1000 });
    history.push({ question: ask, reply: reply.message, itemIds: ids(reply), combos: reply.combos.map((c) => c.lines.map(({ itemId, quantity }) => ({ itemId, quantity }))) });
  }
  return { id: question.id, round, turns, unchanged: snapshot(db) === before };
}

/** 一題要每一輪都答對才算對；第 10 題三小題都對才得分 */
export function scoreAcceptance(runs: AcceptanceRun[]) {
  const passed = (r: AcceptanceRun) => r.unchanged && r.turns.every((t) => t.reply && t.problems.length === 0);
  const number = (r: AcceptanceRun) => r.id.replace(/\D+$/, "");
  const points = [...new Set(runs.map(number))].map((id) => ({ id, list: runs.filter((r) => number(r) === id) })).map(({ id, list }) => ({ id, ok: list.every(passed), passed: list.filter(passed).length, total: list.length }));
  const score = points.filter((p) => p.ok).length;
  return { points, score, unchanged: runs.every((r) => r.unchanged), accepted: score >= 8 && points.find((p) => p.id === "10")?.ok === true && runs.every((r) => r.unchanged) };
}
