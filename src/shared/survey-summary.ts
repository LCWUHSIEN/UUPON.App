import type { SurveyQuestion } from "./templates";

/** 意見性質，依點鑽人員處理的優先順序排列 */
export const opinionKinds = ["complaint", "suggestion", "praise", "other"] as const;
export type OpinionKind = (typeof opinionKinds)[number];
export const opinionKindLabels: Record<OpinionKind, string> = { complaint: "不滿意", suggestion: "建議", praise: "稱讚", other: "其他意見" };

/** 問卷摘要的一項重點：每項都要引用同一活動的回覆，讓點鑽人員回查原文 */
export interface SummaryPoint {
  title: string;
  kind: OpinionKind;
  responseIds: string[];
}

/** 一則去識別化的回覆：只有回覆編號、題目與答案，不含會員、驗證編號與時間 */
export interface SurveyResponseView {
  id: string;
  /** 依回覆順序的流水號，畫面上用來稱呼回覆 */
  number: number;
  answers: { question: string; answer: string }[];
}

export interface ChoiceTally {
  question: string;
  counts: { label: string; count: number }[];
}

export interface SurveyResponses {
  campaignName: string;
  total: number;
  pageSize: number;
  responses: SurveyResponseView[];
}

export interface SurveySummary {
  ai: { provider: string; simulated: boolean };
  responseCount: number;
  choices: ChoiceTally[];
  points: SummaryPoint[];
  /** 有填文字、但沒有被任何重點引用的回覆編號，讓點鑽人員檢查有沒有遺漏 */
  uncited: string[];
  /** 重點引用與未歸入重點的原文，每一項最多 EVIDENCE_PER_POINT 則 */
  evidence: SurveyResponseView[];
}

export const RESPONSE_PAGE_SIZE = 10;
export const EVIDENCE_PER_POINT = 10;

export const MASKED = "[已遮蔽]";
const email = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
// 半形與全形數字；分隔可以是空白、-、.、括號（含全形），開頭可以是區碼的左括號
const digitRun = /[(（]?[0-9０-９][0-9０-９\s().\-（）]*[0-9０-９]/g;
const digit = /[0-9０-９]/g;
/** 這麼多位數以上的數字串視為電話或證號 */
const MIN_ID_DIGITS = 8;

/** 遮蔽原文中像電話、Email 的內容。會員已被提醒不要填個資，這是第二道防線。 */
export function maskPersonalData(text: string): string {
  return text
    .replace(email, MASKED)
    .replace(digitRun, (run) => ((run.match(digit)?.length ?? 0) >= MIN_ID_DIGITS ? MASKED : run));
}

/**
 * 覆核 AI 的摘要：每項重點至少引用一則回覆，而且只能引用這個活動的回覆。
 * 有任何一項不符合就視為摘要失敗（回傳 null），畫面改為只顯示原文。
 * 重點依提到的回覆數由多到少排列，不採用 AI 給的順序。
 */
export function acceptSummary(output: { points: SummaryPoint[] }, responseIds: string[]): SummaryPoint[] | null {
  const known = new Set(responseIds);
  const points: SummaryPoint[] = [];
  for (const { title, kind, responseIds: cited } of output.points) {
    const unique = [...new Set(cited)];
    if (unique.length === 0 || unique.some((id) => !known.has(id))) return null;
    points.push({ title, kind, responseIds: unique });
  }
  return points.sort((a, b) => b.responseIds.length - a.responseIds.length);
}

/** 意見的議題；同一個重點只會有同一個議題的意見，引用數才不會被誤讀 */
export const opinionTopics = [
  "調味（甜度、鹹度、辣度）", "風味與品質", "價格", "優惠與促銷", "等候與出餐速度", "服務態度", "環保與包裝",
  "品項與配料選擇", "延長或再次供應", "新品與活動通知", "門市環境", "其他",
] as const;

/** AI 從一則回覆拆出的一個意見；quote 是原文片段 */
export interface Opinion {
  responseId: string;
  quote: string;
  topic: (typeof opinionTopics)[number];
  kind: OpinionKind;
}

export interface OpinionGroup {
  kind: OpinionKind;
  quotes: string[];
  responseIds: string[];
}

/** 比對原文時忽略標點與空白：AI 抄寫時常改動句尾標點 */
const plain = (text: string) => text.replace(/[\p{P}\p{S}\s]/gu, "");
export const TITLE_MAX = 60;

const groupKey = ({ topic, kind }: Opinion) => `${topic}:${kind === "praise" || kind === "other" ? kind : "action"}`;

/**
 * 同一則回覆的兩個意見分屬不同組，片段卻互相包含的回覆編號。
 * 例如「品質不錯，但有點貴」整句被抄成稱讚，稱讚的重點就會混進價格。
 */
export function overlappingOpinions(opinions: Opinion[]): string[] {
  return [...new Set(opinions.filter((a) => opinions.some((b) => a !== b && a.responseId === b.responseId && groupKey(a) !== groupKey(b)
    && plain(a.quote).includes(plain(b.quote)))).map(({ responseId }) => responseId))];
}

/**
 * 依議題把意見分組，稱讚、其他意見與需要處理的意見分開。
 * 片段不在該則原文裡的意見不採用；同組只要有一個不滿意，就列為不滿意，讓點鑽人員優先處理。
 */
export function groupOpinions(opinions: Opinion[], answers: { responseId: string; text: string }[]): OpinionGroup[] {
  const texts = new Map<string, string>();
  for (const { responseId, text } of answers) texts.set(responseId, `${texts.get(responseId) ?? ""}\n${plain(text)}`);
  const groups = new Map<string, OpinionGroup>();
  for (const opinion of opinions) {
    const { responseId, quote, kind } = opinion;
    if (!plain(quote) || !texts.get(responseId)?.includes(plain(quote))) continue;
    const key = groupKey(opinion);
    const group = groups.get(key) ?? { kind, quotes: [], responseIds: [] };
    if (kind === "complaint") group.kind = kind;
    if (!group.quotes.includes(quote)) group.quotes.push(quote);
    if (!group.responseIds.includes(responseId)) group.responseIds.push(responseId);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** 重點的標題：只有一句就直接用原文；AI 的標題太長、沒寫或出現原文沒有的數字時，改用原文片段 */
export function groupTitle({ quotes }: OpinionGroup, suggested?: string): string {
  const joined = quotes.map((q) => q.trim().replace(/[。．.！!]+$/u, "")).join("；");
  const numbers = suggested?.match(/\d+/g) ?? [];
  const usable = quotes.length > 1 && suggested?.trim() && suggested.trim().length <= TITLE_MAX && numbers.every((n) => joined.includes(n));
  const title = usable ? suggested!.trim().replace(/。$/u, "") : joined;
  return title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;
}

/** 沒有被任何重點引用的回覆，依原本順序 */
export function uncitedResponses(points: SummaryPoint[], responseIds: string[]): string[] {
  const cited = new Set(points.flatMap((p) => p.responseIds));
  return responseIds.filter((id) => !cited.has(id));
}

/** 選擇題的回答數由規則計算，不交給 AI。answers 是每則回覆依題目順序的答案文字。 */
export function tallyChoices(questions: SurveyQuestion[], answers: string[][]): ChoiceTally[] {
  return questions.filter(({ kind }) => kind === "choice").map(({ index, text, options }) => ({
    question: text,
    counts: options.map(({ label }) => ({ label, count: answers.filter((a) => a[index] === label).length })),
  }));
}

/** 最大餘數法，同餘數時依原順序分配，避免四捨五入後加總偏離 100%。 */
export function distribution(counts: ChoiceTally["counts"]) {
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  if (!total) return { total, rows: [] };
  const rows = counts.map(item => ({ ...item, percent: Math.floor(item.count * 100 / total) }));
  const remaining = 100 - rows.reduce((sum, row) => sum + row.percent, 0);
  const remainder = (row: typeof rows[number]) => row.count * 100 % total;
  const ranked = [...rows].sort((a, b) => remainder(b) - remainder(a));
  for (const row of ranked.slice(0, remaining)) row.percent++;
  return { total, rows };
}

/** 同一回覆在不同重點分別計數，只有被引用的回覆進入統計。 */
export function tallyOpinions(points: SummaryPoint[]) {
  const counts = opinionKinds.map(kind => ({
    label: opinionKindLabels[kind],
    count: points.filter(p => p.kind === kind).reduce((sum, p) => sum + new Set(p.responseIds).size, 0),
  }));
  return { responses: new Set(points.flatMap(p => p.responseIds)).size, ...distribution(counts) };
}
