import { verifyPurchase } from "./purchase";

/** 模板專屬欄位的描述，點鑽管理端依此畫出表單。lines：一行一筆的文字清單。 */
export interface TemplateField {
  key: string;
  label: string;
  kind: "lines" | "number";
}

export interface SurveyAnswer {
  questionIndex: number;
  /** 選擇題的答案 */
  optionId?: string;
  /** 文字題的答案（選填） */
  text?: string;
}

export interface SurveyQuestion {
  index: number;
  text: string;
  /** choice：選擇模擬答案；text：自由文字（選填，請勿填個資） */
  kind: "choice" | "text";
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
/** 文字題單則回覆的長度上限 */
export const MAX_SURVEY_TEXT_LENGTH = 200;
export const surveyOptions = [
  { value: "interested", label: "我會想試試看" },
  { value: "unsure", label: "我想再了解" },
  { value: "not-interested", label: "目前沒有興趣" },
] as const;

function lines(fields: Record<string, unknown>, key: string): string[] {
  const raw: unknown[] = Array.isArray(fields[key]) ? fields[key] : [];
  return raw.filter((question): question is string => typeof question === "string")
    .map((question) => question.trim())
    .filter(Boolean);
}

const surveyQuestions = (fields: Record<string, unknown>) => lines(fields, "questions");
const openQuestions = (fields: Record<string, unknown>) => lines(fields, "openQuestions");

const survey: TaskTemplate = {
  id: "survey",
  name: "品牌問卷",
  maxDays: 90,
  minReward: 1,
  maxReward: 200,
  fields: [
    { key: "questions", label: `問卷題目（一行一題，最多 ${MAX_SURVEY_QUESTIONS} 題）`, kind: "lines" },
    { key: "openQuestions", label: `文字題（一行一題，選填，與選擇題合計最多 ${MAX_SURVEY_QUESTIONS} 題）`, kind: "lines" },
  ],
  checkFields(fields) {
    const choice = surveyQuestions(fields).length;
    const total = choice + openQuestions(fields).length;
    if (choice === 0) return ["品牌問卷至少要有 1 題選擇題"];
    if (total > MAX_SURVEY_QUESTIONS) return [`品牌問卷最多 ${MAX_SURVEY_QUESTIONS} 題`];
    return [];
  },
  suggestedReward: 50,
  draftFields: ({ brandName, goal }) => ({
    questions: [`你對${brandName}的「${goal.slice(0, 30)}」有興趣嗎？`],
    openQuestions: [`你對${brandName}有什麼想法或建議？`],
  }),
  requirement: (fields) => openQuestions(fields).length > 0
    ? "每題選擇一個模擬答案。文字題選填，請勿填寫個人資料。"
    : "每題選擇一個模擬答案。",
  survey: {
    questions: (fields) => [
      ...surveyQuestions(fields).map((text) => ({ text, kind: "choice" as const, options: surveyOptions })),
      ...openQuestions(fields).map((text) => ({ text, kind: "text" as const, options: [] })),
    ].map((question, index) => ({ index, ...question })),
    verify(fields, answers) {
      const choice = surveyQuestions(fields);
      const open = openQuestions(fields);
      const questions = [...choice, ...open];
      if (choice.length === 0 || questions.length > MAX_SURVEY_QUESTIONS) return null;
      const byQuestion = new Map<number, SurveyAnswer>();
      for (const answer of answers) {
        if (answer.questionIndex < 0 || answer.questionIndex >= questions.length || byQuestion.has(answer.questionIndex)) return null;
        byQuestion.set(answer.questionIndex, answer);
      }
      const labels: string[] = [];
      for (const index of questions.keys()) {
        const answer = byQuestion.get(index);
        if (index < choice.length) {
          const option = surveyOptions.find(({ value }) => value === answer?.optionId);
          if (!option) return null;
          labels.push(option.label);
        } else {
          const text = (answer?.text ?? "").trim();
          if (text.length > MAX_SURVEY_TEXT_LENGTH) return null;
          labels.push(text);
        }
      }
      return { questions, answers: labels };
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
