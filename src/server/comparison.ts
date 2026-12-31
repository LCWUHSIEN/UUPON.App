import {
  scoreOutcome,
  summarize,
  type ComparisonSummary,
  type Expectation,
  type ModeOutcome,
  type ResultKey,
  type Score,
  type ScoredResult,
} from "../shared/search-comparison";
import { searchStatusLabels, testLocations, type SearchIntent, type SearchResult, type TestLocationId } from "../shared/search";
import type { SearchIntentProvider } from "./ai/search-intent";
import { DEMO_PASSWORD } from "./accounts";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";

/** 題目開始前的會員狀態，透過真實流程建立：問卷累點、指定消費累點、兌換票券 */
export type MemberSetup = "fresh" | "points-50" | "points-80" | "holding-latte";

export const memberSetupLabels: Record<MemberSetup, string> = {
  fresh: "0 點、沒有票券",
  "points-50": "50 點、沒有票券",
  "points-80": "80 點、沒有票券",
  "holding-latte": "10 點、持有燕麥拿鐵兌換券",
};

export interface ComparisonQuestion {
  id: string;
  /** 會員輸入的同一句話，兩種搜尋都用它 */
  text: string;
  location: TestLocationId;
  radiusKm: number;
  displayTime: string;
  member: MemberSetup;
  /**
   * 事先人工標註，依示範資料與規則手算，不是由程式產生。
   * 可接受的結果只能是會員現在就能採取行動的：「現在可用」，或「需先兌券」而且點數足夠（見 isActionable）。
   */
  expectation: Expectation;
  /** 標註的理由 */
  note: string;
}

const LATTE = "redemption-cloudbean-latte";
const BEANS = "redemption-cloudbean-beans";
const XINYI = "store-cloudbean-xinyi";
const DAAN = "store-cloudbean-daan";
const SUNDAY = "2026-12-20T10:00";
const MONDAY_NOON = "2026-12-21T12:00";

const key = (itemId: string, storeId: string, status: ResultKey["status"]): ResultKey => ({ itemId, storeId, status });
const answer = (...acceptable: ResultKey[]): Expectation => ({ kind: "answer", acceptable });
const none: Expectation = { kind: "none" };

/** 搜尋比較題庫：12 題有合格答案、8 題沒有。 */
export const comparisonQuestions: ComparisonQuestion[] = [
  { id: "Q01", text: "我現在附近哪裡可以用點數折抵咖啡？", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "holding-latte",
    expectation: answer(key(LATTE, XINYI, "now-available"), key(LATTE, DAAN, "now-available")),
    note: "持有拿鐵券，信義店與大安店都營業中" },
  { id: "Q02", text: "拿鐵", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "holding-latte",
    expectation: answer(key(LATTE, XINYI, "now-available"), key(LATTE, DAAN, "now-available")),
    note: "關鍵字寫法；持有拿鐵券" },
  { id: "Q03", text: "我在大安區，附近哪裡可以用拿鐵券？", location: "daan", radiusKm: 1, displayTime: SUNDAY, member: "holding-latte",
    expectation: answer(key(LATTE, DAAN, "now-available")),
    note: "1 公里內只有大安店" },
  { id: "Q04", text: "大安店現在能用拿鐵兌換券嗎", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "holding-latte",
    expectation: answer(key(LATTE, DAAN, "now-available")),
    note: "問的是大安店，第一筆必須是大安店" },
  { id: "Q05", text: "週一中午附近哪裡可以用拿鐵券？", location: "daan", radiusKm: 3, displayTime: MONDAY_NOON, member: "holding-latte",
    expectation: answer(key(LATTE, XINYI, "now-available")),
    note: "週一大安店公休，只有信義店能用" },
  { id: "Q06", text: "燕麥拿鐵", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-50",
    expectation: answer(key(LATTE, XINYI, "needs-ticket"), key(LATTE, DAAN, "needs-ticket")),
    note: "關鍵字寫法；50 點足夠兌換 40 點的拿鐵券" },
  { id: "Q07", text: "我有 50 點，可以換什麼咖啡優惠？", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-50",
    expectation: answer(key(LATTE, XINYI, "needs-ticket"), key(LATTE, DAAN, "needs-ticket")),
    note: "50 點只夠拿鐵券（40 點），不夠單品豆（60 點）" },
  { id: "Q08", text: "咖啡豆", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-80",
    expectation: answer(key(BEANS, XINYI, "needs-ticket")),
    note: "關鍵字寫法；單品豆只在信義店，80 點足夠兌換 60 點的單品豆" },
  { id: "Q09", text: "雲豆咖啡 信義", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-50",
    expectation: answer(key(LATTE, XINYI, "needs-ticket")),
    note: "關鍵字寫法；50 點在信義店只夠拿鐵券，單品豆還差 10 點" },
  { id: "Q10", text: "信義區有沒有可以兌換的咖啡豆", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-80",
    expectation: answer(key(BEANS, XINYI, "needs-ticket")),
    note: "單品豆只在信義店，80 點足夠兌換" },
  { id: "Q11", text: "附近的咖啡店有什麼點數優惠", location: "zhongshan", radiusKm: 3, displayTime: SUNDAY, member: "points-50",
    expectation: answer(key(LATTE, DAAN, "needs-ticket")),
    note: "中山區 3 公里內只有大安店（約 2.4 公里），信義店超出範圍；50 點足夠兌換拿鐵券" },
  { id: "Q12", text: "附近有 latte 可以折抵嗎", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "holding-latte",
    expectation: answer(key(LATTE, XINYI, "now-available"), key(LATTE, DAAN, "now-available")),
    note: "用英文說法，持有拿鐵券" },
  { id: "Q13", text: "附近哪裡可以用點數折抵麵包？", location: "xinyi", radiusKm: 5, displayTime: SUNDAY, member: "fresh",
    expectation: none, note: "烘焙品牌沒有兌換項目" },
  { id: "Q14", text: "酸種麵包兌換券", location: "zhongshan", radiusKm: 3, displayTime: SUNDAY, member: "fresh",
    expectation: none, note: "關鍵字寫法；沒有這個兌換項目" },
  { id: "Q15", text: "附近有壽司可以折抵嗎？", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "fresh",
    expectation: none, note: "沒有壽司品牌" },
  { id: "Q16", text: "中山區附近可以折抵拿鐵嗎", location: "zhongshan", radiusKm: 1, displayTime: SUNDAY, member: "holding-latte",
    expectation: none, note: "中山區 1 公里內沒有咖啡門市" },
  { id: "Q17", text: "我想用點數換珍珠奶茶", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "points-50",
    expectation: none, note: "沒有飲料品牌" },
  { id: "Q18", text: "2 月還能用拿鐵兌換券嗎", location: "xinyi", radiusKm: 3, displayTime: "2027-02-01T10:00", member: "holding-latte",
    expectation: none, note: "票券與兌換項目都在 2027-01-31 到期" },
  { id: "Q19", text: "週一大安店可以用拿鐵券嗎", location: "daan", radiusKm: 1, displayTime: MONDAY_NOON, member: "holding-latte",
    expectation: none, note: "1 公里內只有大安店，週一公休；只能顯示門市打烊中" },
  { id: "Q20", text: "我只有 10 點，附近可以換單品豆嗎", location: "xinyi", radiusKm: 3, displayTime: SUNDAY, member: "holding-latte",
    expectation: none, note: "持有拿鐵券後只剩 10 點，單品豆要 60 點" },
];

export interface ModeResult {
  outcome: ModeOutcome;
  score: Score;
}

export interface ComparisonRow {
  question: ComparisonQuestion;
  keyword: ModeResult;
  ai: ModeResult & { intent: SearchIntent | null };
}

export interface ComparisonReport {
  ai: { provider: string; simulated: boolean };
  /** 報告用的名稱，從示範資料讀取 */
  names: { items: Record<string, string>; stores: Record<string, string> };
  rows: ComparisonRow[];
  summary: { keyword: ComparisonSummary; ai: ComparisonSummary };
}

type App = ReturnType<typeof createApp>;

async function call(app: App, method: string, path: string, body?: unknown, cookie = "") {
  const res = await app.request(path, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function expectOk(app: App, method: string, path: string, body?: unknown, cookie?: string) {
  const res = await call(app, method, path, body, cookie);
  if (res.status >= 400) throw new Error(`題目準備失敗：${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** 準備題目要發布活動與設定展示時間，以示範的管理者帳號登入 */
async function logInAsAdmin(app: App): Promise<string> {
  const res = await app.request("/api/admin/login", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: "mb01", password: DEMO_PASSWORD }),
  });
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error(`題目準備失敗：無法登入管理端（${res.status}）`);
  return cookie;
}

/** 透過真實的 API 流程建立會員狀態：完成 #2 問卷得 50 點；需要時再完成 #11 指定消費（+30）或兌換 #3 的拿鐵券（−40） */
async function prepareMember(app: App, setup: MemberSetup) {
  if (setup === "fresh") return;
  const cookie = await logInAsAdmin(app);
  const campaign = "campaign-cloudbean-survey";
  for (const action of ["submit", "approve-and-publish"]) {
    await expectOk(app, "POST", `/api/admin/campaigns/${campaign}/actions`, { action }, cookie);
  }
  const task = await expectOk(app, "GET", `/api/member/tasks/${campaign}`);
  const answers = task.questions.map((q: { index: number; kind: string }) =>
    q.kind === "text" ? { questionIndex: q.index, text: "示範回覆" } : { questionIndex: q.index, optionId: "interested" });
  await expectOk(app, "POST", `/api/member/tasks/${campaign}/survey`, { answers });
  if (setup === "points-80") {
    const purchase = "campaign-cloudbean-purchase";
    for (const action of ["submit", "approve-and-publish"]) {
      await expectOk(app, "POST", `/api/admin/campaigns/${purchase}/actions`, { action }, cookie);
    }
    await expectOk(app, "POST", `/api/member/tasks/${purchase}/purchase`, { transactionId: "demo-pos-180" });
  }
  if (setup === "holding-latte") {
    await expectOk(app, "POST", "/api/member/redemptions", {
      itemId: LATTE, requestId: "00000000-0000-4000-8000-0000000000c7", expectedPoints: 40,
    });
  }
}

const toScored = (results: SearchResult[]): ScoredResult[] =>
  results.map((r) => ({ itemId: r.itemId, storeId: r.store.id, status: r.status, pointsShort: r.pointsShort }));

export interface ComparisonOptions {
  questions?: ComparisonQuestion[];
  /** 要比較的 AI 供應商；省略時用 createApp 的預設（目前為模擬 AI） */
  searchIntent?: SearchIntentProvider;
  /** 每題之間等待的毫秒數；接真實模型時用來避開每分鐘的請求上限（ADR 0008） */
  delayMs?: number;
}

/** 以同一份題庫、資料與規則，分別執行關鍵字搜尋與 AI 搜尋。每題都用一個全新的示範資料庫。 */
export async function runSearchComparison(options: ComparisonOptions = {}): Promise<ComparisonReport> {
  const { questions = comparisonQuestions, searchIntent, delayMs = 0 } = options;
  const rows: ComparisonRow[] = [];
  let ai = { provider: "unknown", simulated: true };
  const names: ComparisonReport["names"] = { items: {}, stores: {} };
  for (const [index, question] of questions.entries()) {
    if (index > 0 && delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    const db = openDatabase(":memory:");
    try {
      seedDemo(db);
      for (const r of db.prepare("SELECT id, title FROM redemption_items").all() as { id: string; title: string }[]) names.items[r.id] = r.title;
      for (const r of db.prepare("SELECT id, name FROM stores").all() as { id: string; name: string }[]) names.stores[r.id] = r.name;
      const app = createApp(db, undefined, { searchIntent });
      // 供應商資訊從設定取得，AI 全部失敗時報告也能正確標示是否為模擬
      ai = (await expectOk(app, "GET", "/api/member/search/options")).ai;
      await prepareMember(app, question.member);
      await expectOk(app, "PUT", "/api/settings/display-time", { displayTime: question.displayTime }, await logInAsAdmin(app));
      const where = { location: question.location, radius: String(question.radiusKm) };

      const keywordRes = await expectOk(app, "GET", `/api/member/search?${new URLSearchParams({ ...where, q: question.text })}`);
      const keywordOutcome: ModeOutcome = { kind: "results", results: toScored(keywordRes.results) };

      const aiRes = await call(app, "GET", `/api/member/search/ai?${new URLSearchParams({ ...where, question: question.text })}`);
      let aiOutcome: ModeOutcome;
      let intent: SearchIntent | null = null;
      if (aiRes.status === 503) {
        aiOutcome = { kind: "ai-failed" };
      } else if (aiRes.status !== 200) {
        throw new Error(`AI 搜尋回應異常：${question.id} → ${aiRes.status}`);
      } else {
        intent = aiRes.body.ai.intent;
        aiOutcome = aiRes.body.ai.understood ? { kind: "results", results: toScored(aiRes.body.results) } : { kind: "not-understood" };
      }

      rows.push({
        question,
        keyword: { outcome: keywordOutcome, score: scoreOutcome(question.expectation, keywordOutcome) },
        ai: { outcome: aiOutcome, score: scoreOutcome(question.expectation, aiOutcome), intent },
      });
    } finally {
      db.close();
    }
  }
  return {
    ai,
    names,
    rows,
    summary: {
      keyword: summarize(rows.map((r) => ({ expectation: r.question.expectation, score: r.keyword.score }))),
      ai: summarize(rows.map((r) => ({ expectation: r.question.expectation, score: r.ai.score }))),
    },
  };
}

type Names = ComparisonReport["names"];
const locationName = (id: TestLocationId) => testLocations.find((l) => l.id === id)?.name ?? id;

function describeKey(names: Names, k: ResultKey | ScoredResult): string {
  const short = "pointsShort" in k && k.status === "needs-ticket" && k.pointsShort > 0 ? `，還差 ${k.pointsShort} 點` : "";
  return `${names.items[k.itemId] ?? k.itemId}@${names.stores[k.storeId] ?? k.storeId}（${searchStatusLabels[k.status]}${short}）`;
}

function describeExpectation(names: Names, e: Expectation): string {
  return e.kind === "none" ? "無合格結果" : e.acceptable.map((k) => describeKey(names, k)).join("、");
}

function describeMode(names: Names, expectation: Expectation, result: ModeResult, intent?: SearchIntent | null): string {
  const passText = expectation.kind === "none" ? "✅ 正確回報無可用結果" : "✅ 合格";
  const failText = expectation.kind === "none" ? "❌ 回傳了可用的結果" : "❌ 不合格";
  const score = { pass: passText, fail: failText, "not-understood": "⚠️ AI 無法理解", "ai-failed": "⚠️ AI 失敗" }[result.score];
  const parts = [score];
  if (intent && result.outcome.kind === "results") {
    const understood = [intent.category && `類別「${intent.category}」`, intent.keywords.length > 0 && `關鍵字「${intent.keywords.join("、")}」`]
      .filter(Boolean).join("、");
    parts.push(`理解為${understood}`);
  }
  if (result.outcome.kind === "results") {
    parts.push(result.outcome.results.length === 0 ? "沒有結果" : `第一筆：${describeKey(names, result.outcome.results[0])}`);
  }
  return parts.join("<br>");
}

const cell = (text: string) => text.replaceAll("|", "\\|");

/** 產生 Markdown 報告。內容只由題庫與執行結果決定，重跑會得到相同的檔案。 */
export function renderComparisonReport(report: ComparisonReport): string {
  const { keyword, ai } = report.summary;
  const lines: string[] = ["# 搜尋比較實測結果（#7）", ""];
  if (report.ai.simulated) {
    lines.push(
      `> **本次 AI 搜尋使用模擬 AI（規則對照，供應商：${report.ai.provider}），結果只驗證操作流程，不代表真實模型的成效。**`,
      "> 換成真實模型（設定 `UUPON_AI=gemini`，見 ADR 0008）後重新執行 `npm run compare:search`，才會得到正式數據。", "",
    );
  } else {
    lines.push(`> 本次 AI 搜尋使用真實 AI（供應商：${report.ai.provider}），由 AI 產生，請確認內容。AI 只負責理解問句，資格仍由平台規則判定。`, "");
  }
  lines.push(
    "## 方法", "",
    `- 題庫 ${report.rows.length} 題：${keyword.answer.total} 題有合格答案、${keyword.none.total} 題沒有合格答案。每題事先人工標註可接受的優惠、門市與狀態，或標註「無合格結果」（見 \`src/server/comparison.ts\`）。`,
    "- 兩組使用**同一句話**、同一個測試位置、搜尋範圍、展示時間、示範資料與資格規則。每題都在全新的示範資料庫上執行；會員狀態透過真實流程建立（完成問卷得 50 點、兌換拿鐵券）。",
    "- **合格的結果是會員現在就能採取行動的結果**：「現在可用」，或「需先兌券」而且點數足夠。標註與計分都依這條規則。",
    "- 答案題：第一筆必須是能採取行動、且在可接受清單內的結果才算合格。無解題：結果裡沒有任何能採取行動的項目（例如只有門市打烊中、或點數不足的需先兌券），才算正確回報無可用結果。",
    "- AI 搜尋的「AI 無法理解」與「AI 失敗」另外記錄，不算合格，也不算正確回報無可用結果。",
    "- 依維護者決定，不設通過門檻，只呈現實測結果。", "",
    "## 結果摘要", "",
    "| 項目 | 關鍵字搜尋 | AI 搜尋 |",
    "| --- | --- | --- |",
    `| 答案題：第一筆合格 | ${keyword.answer.pass} / ${keyword.answer.total} | ${ai.answer.pass} / ${ai.answer.total} |`,
    `| 無解題：正確回報無可用結果 | ${keyword.none.pass} / ${keyword.none.total} | ${ai.none.pass} / ${ai.none.total} |`,
    `| AI 無法理解 | — | ${ai.notUnderstood} |`,
    `| AI 失敗 | — | ${ai.aiFailed} |`, "",
    "## 逐題結果", "",
    "| 題號 | 問句 | 位置／範圍 | 展示時間 | 會員狀態 | 可接受的結果 | 關鍵字搜尋 | AI 搜尋 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const row of report.rows) {
    const q = row.question;
    const n = report.names;
    lines.push(`| ${q.id} | ${cell(q.text)} | ${locationName(q.location)}／${q.radiusKm} 公里 | ${q.displayTime.replace("T", " ")} | ${memberSetupLabels[q.member]} | ${cell(describeExpectation(n, q.expectation))}<br>（${cell(q.note)}） | ${describeMode(n, q.expectation, row.keyword)} | ${describeMode(n, q.expectation, row.ai, row.ai.intent)} |`);
  }
  lines.push(
    "", "## 限制", "",
    "- 結論只適用於這份題庫與示範資料，不代表真實會員的搜尋行為、回訪率或門市營收（規格補充說明）。",
    "- 關鍵字搜尋要求每個詞都字面命中；完整問句通常沒有結果，所以它在無解題的「正確回報」大多是因為什麼都沒找到，不代表能分辨有沒有合格優惠。",
    "- 模擬 AI 只認得詞彙表上的詞（見 `src/server/ai/search-intent.ts`），不認得的說法一律記為「AI 無法理解」。",
    "- 目前 AI 輸出的搜尋條件只有類別與關鍵字，沒有門市欄位；像 Q04 這樣指定門市的問題，兩種搜尋都無法依門市排序。",
    "- 示範資料只有兩個品牌、兩個兌換項目、三個測試位置與一位示範會員。",
    "- 可接受結果由維護者依示範資料與規則人工標註，標註本身也可能有判斷差異。初版標註有 4 題與上述規則不一致，已在程式碼審查後依規則修正（Q08–Q11），並以兩題規則相關的無解題（Q19、Q20）取代兩題品牌不存在的題目。",
  );
  return `${lines.join("\n")}\n`;
}
