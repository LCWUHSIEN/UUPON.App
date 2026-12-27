import { weekdayOf, weekdaysText } from "./hours";
import {
  isReturningMember, verifyOffPeak, verifyPurchase, verifyReturn, type PurchaseCampaign, type PurchaseEvidence, type PurchaseRejection,
} from "./purchase";
import { addDays, periodDays } from "./schedule";
import type { TicketActivity } from "./ticket-task";

/** 模板專屬欄位的描述，點鑽管理端依此畫出表單。lines：一行一筆的文字清單；choices：選擇題的清單，每題有題目與選項（ChoiceQuestion）；weekdays：星期（0 = 星期日）的陣列；time：HH:MM。 */
export interface TemplateField {
  key: string;
  label: string;
  kind: "lines" | "choices" | "number" | "weekdays" | "time";
}

/** 選擇題。只寫題目（字串）時使用預設選項，舊資料與 AI 產生的題目都是這種 */
export type ChoiceQuestion = string | { text: string; options: string[] };

/** 選擇題填 optionId，開放式題目填 text */
export interface SurveyAnswer {
  questionIndex: number;
  optionId?: string;
  text?: string;
}

export interface SurveyQuestion {
  index: number;
  kind: "choice" | "text";
  text: string;
  /** 開放式題目沒有選項 */
  options: readonly { value: string; label: string }[];
}

export interface SurveyResponse {
  questions: string[];
  answers: string[];
}

interface SurveyTemplate {
  questions(fields: Record<string, unknown>): SurveyQuestion[];
  verify(fields: Record<string, unknown>, answers: SurveyAnswer[]): SurveyResponse | null;
}

interface PurchaseTemplate {
  /** history：會員在活動品牌所有已完成交易的時間 */
  verify(campaign: PurchaseCampaign, transaction: PurchaseEvidence, displayTime: string, history: readonly string[]): PurchaseRejection | "invalid-task" | "eligible";
  /** 只給部分會員的任務：不符合的會員看不到活動 */
  invites?(campaign: PurchaseCampaign, displayTime: string, history: readonly string[]): boolean;
}

/** 任務模板：任務的種類。新增種類 = 新增一筆登記，點鑽管理端只能從登記表中選擇。 */
export interface TaskTemplate {
  id: string;
  name: string;
  /** 長度上限（天，含首尾兩天） */
  maxDays: number;
  minReward: number;
  maxReward: number;
  fields: TemplateField[];
  /** 模板專屬欄位的檢查，回傳違規訊息 */
  checkFields(fields: Record<string, unknown>): string[];
  /** 專屬欄位與活動期間合起來的檢查，例如期間內沒有任何指定的星期 */
  checkPeriod?(fields: Record<string, unknown>, startDate: string, endDate: string): string[];
  /** 會員要做什麼才算完成任務；任務頁與任務推薦都顯示這段文字 */
  requirement(fields: Record<string, unknown>): string;
  /** AI 產生草稿時的建議獎勵點數（須在 minReward–maxReward 內） */
  suggestedReward: number;
  /** AI 產生草稿時的專屬欄位；由模板自己描述，編輯器與審核規則不需要認識模板 */
  draftFields(context: { brandName: string; goal: string; constraints: string }): Record<string, unknown>;
  survey?: SurveyTemplate;
  /** 以模擬 POS 交易驗證的任務 */
  purchase?: PurchaseTemplate;
  /** 以票券紀錄驗證的任務：核銷票券，或好友領取贈送的票券 */
  ticket?: { activity: TicketActivity };
}

export const MAX_SURVEY_QUESTIONS = 10;
/** 開放式題目每題的字數上限 */
export const SURVEY_TEXT_MAX = 200;
const surveyOptions = [
  { value: "interested", label: "我會想試試看" },
  { value: "unsure", label: "我想再了解" },
  { value: "not-interested", label: "目前沒有興趣" },
] as const;

function lines(value: unknown): string[] {
  const raw: unknown[] = Array.isArray(value) ? value : [];
  return raw.filter((line): line is string => typeof line === "string")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** 沒有自訂選項的選擇題使用的選項，適合問「想不想嘗試」 */
export const defaultSurveyOptions: readonly string[] = surveyOptions.map((o) => o.label);
export const MIN_SURVEY_OPTIONS = 2;
export const MAX_SURVEY_OPTIONS = 6;
export const SURVEY_OPTION_MAX = 20;

/** 整理成題目與選項：去掉前後空白與空白行，題目空白的不算一題 */
export function choiceQuestions(value: unknown): { text: string; options: string[] }[] {
  const raw: unknown[] = Array.isArray(value) ? value : [];
  return raw.flatMap((item) => {
    const { text, options } = typeof item === "string" ? { text: item, options: defaultSurveyOptions }
      : item && typeof item === "object" ? item as { text?: unknown; options?: unknown } : {};
    return typeof text === "string" && text.trim() ? [{ text: text.trim(), options: lines(options) }] : [];
  });
}

function checkOptions({ text, options }: { text: string; options: string[] }): string[] {
  if (options.length < MIN_SURVEY_OPTIONS || options.length > MAX_SURVEY_OPTIONS) return [`「${text}」的選項要有 ${MIN_SURVEY_OPTIONS} 到 ${MAX_SURVEY_OPTIONS} 個`];
  if (new Set(options).size !== options.length) return [`「${text}」的選項不能重複`];
  if (options.some((o) => o.length > SURVEY_OPTION_MAX)) return [`「${text}」的選項每個最多 ${SURVEY_OPTION_MAX} 字`];
  return [];
}

/** 選擇題在前、開放式題目在後，題號依這個順序 */
function surveyQuestions(fields: Record<string, unknown>): SurveyQuestion[] {
  return [
    ...choiceQuestions(fields.questions).map(({ text, options }) => ({
      kind: "choice" as const, text,
      options: options.map((label, i) => ({ value: surveyOptions.find((o) => o.label === label)?.value ?? `option-${i + 1}`, label })),
    })),
    ...lines(fields.openQuestions).map((text) => ({ kind: "text" as const, text, options: [] })),
  ].map((question, index) => ({ index, ...question }));
}

/** 回傳要保存的答案文字；答案不符合題型就回傳 null */
function answerText(question: SurveyQuestion, answer: SurveyAnswer | undefined): string | null {
  if (!answer) return null;
  if (question.kind === "choice") {
    if (answer.text !== undefined) return null;
    return question.options.find(({ value }) => value === answer.optionId)?.label ?? null;
  }
  if (answer.optionId !== undefined) return null;
  const text = answer.text?.trim() ?? "";
  return text.length > 0 && text.length <= SURVEY_TEXT_MAX ? text : null;
}

const survey: TaskTemplate = {
  id: "survey",
  name: "品牌問卷",
  maxDays: 90,
  minReward: 1,
  maxReward: 200,
  fields: [
    { key: "questions", label: `選擇題（與開放式題目合計最多 ${MAX_SURVEY_QUESTIONS} 題）`, kind: "choices" },
    { key: "openQuestions", label: `開放式題目（一行一題，會員自由填寫，每題最多 ${SURVEY_TEXT_MAX} 字，可留空）`, kind: "lines" },
  ],
  checkFields(fields) {
    const questions = surveyQuestions(fields);
    if (questions.length === 0) return ["品牌問卷至少要有 1 題"];
    if (questions.length > MAX_SURVEY_QUESTIONS) return [`品牌問卷最多 ${MAX_SURVEY_QUESTIONS} 題`];
    return choiceQuestions(fields.questions).flatMap(checkOptions);
  },
  suggestedReward: 50,
  draftFields: ({ brandName, goal }) => ({
    questions: [`你對${brandName}的「${goal.slice(0, 30)}」有興趣嗎？`],
    openQuestions: [`你對${brandName}有什麼想法或建議？`],
  }),
  requirement: (fields) => `回答 ${surveyQuestions(fields).length} 題問卷。`,
  survey: {
    questions: surveyQuestions,
    verify(fields, answers) {
      const questions = surveyQuestions(fields);
      if (questions.length === 0 || questions.length > MAX_SURVEY_QUESTIONS || answers.length !== questions.length) return null;
      const byQuestion = new Map(answers.map((answer) => [answer.questionIndex, answer]));
      const texts: string[] = [];
      for (const question of questions) {
        const text = answerText(question, byQuestion.get(question.index));
        if (text === null) return null;
        texts.push(text);
      }
      return { questions: questions.map(({ text }) => text), answers: texts };
    },
  },
};

const minSpendField: TemplateField = { key: "minSpend", label: "最低消費金額（元）", kind: "number" };
const checkMinSpend = (name: string, { minSpend }: Record<string, unknown>): string[] =>
  typeof minSpend === "number" && Number.isSafeInteger(minSpend) && minSpend >= 1 ? [] : [`${name}的最低消費金額至少 1 元`];
const draftMinSpend = (constraints: string) => Number(constraints.match(/滿\s*(?:NT\$)?\s*(\d+)/)?.[1] ?? 150);

const purchase: TaskTemplate = {
  id: "purchase",
  name: "指定消費",
  maxDays: 90,
  minReward: 1,
  maxReward: 500,
  fields: [minSpendField],
  checkFields(fields) {
    return checkMinSpend("指定消費", fields);
  },
  suggestedReward: 30,
  draftFields: ({ constraints }) => ({ minSpend: draftMinSpend(constraints) }),
  requirement: (fields) => `在適用門市消費滿 NT$${String(fields.minSpend)}，選擇一筆符合條件的模擬 POS 交易。`,
  purchase: { verify: verifyPurchase },
};

const isTime = (value: unknown): value is string => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const weekdays = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : [];

const offPeak: TaskTemplate = {
  id: "off-peak",
  name: "離峰消費",
  maxDays: 90,
  minReward: 1,
  maxReward: 500,
  fields: [
    minSpendField,
    { key: "days", label: "適用星期", kind: "weekdays" },
    { key: "from", label: "時段開始", kind: "time" },
    { key: "to", label: "時段結束", kind: "time" },
  ],
  checkFields(fields) {
    const problems = checkMinSpend("離峰消費", fields);
    if (weekdays(fields.days).length === 0) problems.push("離峰消費至少要選一個星期");
    if (!isTime(fields.from) || !isTime(fields.to)) problems.push("離峰消費要填寫時段開始與結束");
    else if (fields.from >= fields.to) problems.push("離峰消費的時段結束必須晚於開始");
    return problems;
  },
  checkPeriod(fields, startDate, endDate) {
    const days = weekdays(fields.days);
    const length = Math.min(7, periodDays(startDate, endDate));
    return days.length === 0 || Array.from({ length }, (_, i) => weekdayOf(addDays(startDate, i))).some((d) => days.includes(d))
      ? [] : [`活動期間內沒有${weekdaysText(days)}，會員無法完成離峰消費`];
  },
  suggestedReward: 40,
  draftFields({ constraints }) {
    const times = constraints.match(/([01]?\d|2[0-3]):([0-5]\d)\s*[-–~至到]\s*([01]?\d|2[0-3]):([0-5]\d)/);
    const at = (hour: string, minute: string) => `${hour.padStart(2, "0")}:${minute}`;
    return {
      minSpend: draftMinSpend(constraints),
      days: /週末|假日/.test(constraints) ? [6, 0] : [1, 2, 3, 4, 5],
      from: times ? at(times[1], times[2]) : "14:00",
      to: times ? at(times[3], times[4]) : "17:00",
    };
  },
  requirement: (fields) =>
    `${weekdaysText(weekdays(fields.days))} ${String(fields.from)}–${String(fields.to)} 在適用門市消費滿 NT$${String(fields.minSpend)}，選擇一筆符合條件的模擬 POS 交易。`,
  purchase: { verify: verifyOffPeak },
};

const MIN_INACTIVE_DAYS = 7;
const MAX_INACTIVE_DAYS = 365;

const winBack: TaskTemplate = {
  id: "win-back",
  name: "好久不見",
  maxDays: 90,
  minReward: 1,
  maxReward: 500,
  fields: [minSpendField, { key: "inactiveDays", label: `多久沒有消費（天，${MIN_INACTIVE_DAYS}–${MAX_INACTIVE_DAYS}）`, kind: "number" }],
  checkFields(fields) {
    const { inactiveDays: n } = fields;
    const valid = typeof n === "number" && Number.isInteger(n) && n >= MIN_INACTIVE_DAYS && n <= MAX_INACTIVE_DAYS;
    return [...checkMinSpend("好久不見", fields), ...(valid ? [] : [`好久不見的天數須為 ${MIN_INACTIVE_DAYS}–${MAX_INACTIVE_DAYS} 天`])];
  },
  suggestedReward: 50,
  draftFields: ({ constraints }) => ({ minSpend: draftMinSpend(constraints), inactiveDays: Number(constraints.match(/(\d+)\s*天/)?.[1] ?? 30) }),
  requirement: (fields) =>
    `距離上次消費滿 ${String(fields.inactiveDays)} 天後，再到適用門市消費滿 NT$${String(fields.minSpend)}，選擇那一筆模擬 POS 交易。`,
  purchase: { verify: verifyReturn, invites: isReturningMember },
};

const ticketUse: TaskTemplate = {
  id: "ticket-use",
  name: "用券回饋",
  maxDays: 90,
  minReward: 1,
  maxReward: 50,
  fields: [],
  checkFields: () => [],
  suggestedReward: 10,
  draftFields: () => ({}),
  requirement: () => "活動期間在適用門市核銷一張這個品牌的票券，再選擇那一筆核銷紀錄。",
  ticket: { activity: "use" },
};

const giftShare: TaskTemplate = {
  id: "gift-share",
  name: "好友同享",
  maxDays: 90,
  minReward: 1,
  maxReward: 50,
  fields: [],
  checkFields: () => [],
  suggestedReward: 10,
  draftFields: () => ({}),
  requirement: () => "活動期間把這個品牌的票券送給好友，好友領取後，再選擇那一筆贈送紀錄。同一位好友在同一個品牌只能計算一次。",
  ticket: { activity: "gift" },
};

export const taskTemplates: Record<string, TaskTemplate> = Object.fromEntries(
  [survey, purchase, offPeak, winBack, ticketUse, giftShare].map((t) => [t.id, t]),
);

export function getTaskTemplate(id: string | null): TaskTemplate | undefined {
  return id && Object.hasOwn(taskTemplates, id) ? taskTemplates[id] : undefined;
}
