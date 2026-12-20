import { verifyPurchase } from "./purchase";

/** 模板專屬欄位的描述，點鑽管理端依此畫出表單。lines：一行一筆的文字清單。 */
export interface TemplateField {
  key: string;
  label: string;
  kind: "lines" | "number";
}

export interface SurveyAnswer {
  questionIndex: number;
  optionId: string;
}

export interface SurveyQuestion {
  index: number;
  text: string;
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
  survey?: SurveyTemplate;
  purchase?: { verify: typeof verifyPurchase };
}

export const MAX_SURVEY_QUESTIONS = 10;
const surveyOptions = [
  { value: "interested", label: "我會想試試看" },
  { value: "unsure", label: "我想再了解" },
  { value: "not-interested", label: "目前沒有興趣" },
] as const;

function surveyQuestions(fields: Record<string, unknown>): string[] {
  const raw: unknown[] = Array.isArray(fields.questions) ? fields.questions : [];
  return raw.filter((question): question is string => typeof question === "string")
    .map((question) => question.trim())
    .filter(Boolean);
}

const survey: TaskTemplate = {
  id: "survey",
  name: "品牌問卷",
  maxDays: 90,
  minReward: 1,
  maxReward: 200,
  fields: [{ key: "questions", label: `問卷題目（一行一題，最多 ${MAX_SURVEY_QUESTIONS} 題）`, kind: "lines" }],
  checkFields(fields) {
    const questions = surveyQuestions(fields);
    if (questions.length === 0) return ["品牌問卷至少要有 1 題"];
    if (questions.length > MAX_SURVEY_QUESTIONS) return [`品牌問卷最多 ${MAX_SURVEY_QUESTIONS} 題`];
    return [];
  },
  requirement: () => "每題選擇一個模擬答案。",
  survey: {
    questions: (fields) => surveyQuestions(fields).map((text, index) => ({ index, text, options: surveyOptions })),
    verify(fields, answers) {
      const questions = surveyQuestions(fields);
      if (questions.length === 0 || questions.length > MAX_SURVEY_QUESTIONS || answers.length !== questions.length) return null;
      const byQuestion = new Map(answers.map(({ questionIndex, optionId }) => [questionIndex, optionId]));
      const labels: string[] = [];
      for (const index of questions.keys()) {
        const option = surveyOptions.find(({ value }) => value === byQuestion.get(index));
        if (!option) return null;
        labels.push(option.label);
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
  requirement: (fields) => `在適用門市消費滿 NT$${String(fields.minSpend)}，選擇一筆符合條件的模擬 POS 交易。`,
  purchase: { verify: verifyPurchase },
};

export const taskTemplates: Record<string, TaskTemplate> = { survey, purchase };

export function getTaskTemplate(id: string | null): TaskTemplate | undefined {
  return id && Object.hasOwn(taskTemplates, id) ? taskTemplates[id] : undefined;
}
