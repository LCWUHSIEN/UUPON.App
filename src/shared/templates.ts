import { verifyPurchase } from "./purchase";

/** 模板專屬欄位的描述，點鑽管理端依此畫出表單。lines：一行一筆的文字清單。 */
export interface TemplateField {
  key: string;
  label: string;
  kind: "lines" | "number";
}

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
  /** 會員要做什麼才算完成任務；任務頁與任務推薦都顯示這段文字 */
  requirement(fields: Record<string, unknown>): string;
  /** AI 產生草稿時的建議獎勵點數（須在 minReward–maxReward 內） */
  suggestedReward: number;
  /** AI 產生草稿時的專屬欄位；由模板自己描述，編輯器與審核規則不需要認識模板 */
  draftFields(context: { brandName: string; goal: string; constraints: string }): Record<string, unknown>;
  survey?: SurveyTemplate;
  purchase?: { verify: typeof verifyPurchase };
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

/** 選擇題在前、開放式題目在後，題號依這個順序 */
function surveyQuestions(fields: Record<string, unknown>): SurveyQuestion[] {
  return [
    ...lines(fields.questions).map((text) => ({ kind: "choice" as const, text, options: surveyOptions })),
    ...lines(fields.openQuestions).map((text) => ({ kind: "text" as const, text, options: [] })),
  ].map((question, index) => ({ index, ...question }));
}

/** 回傳要保存的答案文字；答案不符合題型就回傳 null */
function answerText(question: SurveyQuestion, answer: SurveyAnswer | undefined): string | null {
  if (!answer) return null;
  if (question.kind === "choice") {
    if (answer.text !== undefined) return null;
    return surveyOptions.find(({ value }) => value === answer.optionId)?.label ?? null;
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
    { key: "questions", label: `選擇題（一行一題；選擇題與開放式題目合計最多 ${MAX_SURVEY_QUESTIONS} 題）`, kind: "lines" },
    { key: "openQuestions", label: `開放式題目（一行一題，會員自由填寫，每題最多 ${SURVEY_TEXT_MAX} 字，可留空）`, kind: "lines" },
  ],
  checkFields(fields) {
    const questions = surveyQuestions(fields);
    if (questions.length === 0) return ["品牌問卷至少要有 1 題"];
    if (questions.length > MAX_SURVEY_QUESTIONS) return [`品牌問卷最多 ${MAX_SURVEY_QUESTIONS} 題`];
    return [];
  },
  suggestedReward: 50,
  draftFields: ({ brandName, goal }) => ({
    questions: [`你對${brandName}的「${goal.slice(0, 30)}」有興趣嗎？`],
    openQuestions: [`你對${brandName}有什麼想法或建議？`],
  }),
  requirement: (fields) => surveyQuestions(fields).some(({ kind }) => kind === "text")
    ? `選擇題每題選擇一個模擬答案，開放式題目填寫簡短意見（每題最多 ${SURVEY_TEXT_MAX} 字，請勿填寫姓名、電話、Email 等個人資料）。`
    : "每題選擇一個模擬答案。",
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

const purchase: TaskTemplate = {
  id: "purchase",
  name: "指定消費",
  maxDays: 90,
  minReward: 1,
  maxReward: 500,
  fields: [{ key: "minSpend", label: "最低消費金額（元）", kind: "number" }],
  checkFields(fields) {
    const minSpend = fields.minSpend;
    if (typeof minSpend !== "number" || !Number.isSafeInteger(minSpend) || minSpend < 1) {
      return ["指定消費的最低消費金額至少 1 元"];
    }
    return [];
  },
  suggestedReward: 30,
  draftFields: ({ constraints }) => ({ minSpend: Number(constraints.match(/滿\s*(?:NT\$)?\s*(\d+)/)?.[1] ?? 150) }),
  requirement: (fields) => `在適用門市消費滿 NT$${String(fields.minSpend)}，選擇一筆符合條件的模擬 POS 交易。`,
  purchase: { verify: verifyPurchase },
};

export const taskTemplates: Record<string, TaskTemplate> = { survey, purchase };

export function getTaskTemplate(id: string | null): TaskTemplate | undefined {
  return id && Object.hasOwn(taskTemplates, id) ? taskTemplates[id] : undefined;
}
