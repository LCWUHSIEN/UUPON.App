/** 模板專屬欄位的描述，點鑽管理端依此畫出表單。lines：一行一筆的文字清單。 */
export interface TemplateField {
  key: string;
  label: string;
  kind: "lines" | "number";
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
}

const MAX_QUESTIONS = 10;

const survey: TaskTemplate = {
  id: "survey",
  name: "品牌問卷",
  maxDays: 90,
  minReward: 1,
  maxReward: 200,
  fields: [{ key: "questions", label: `問卷題目（一行一題，最多 ${MAX_QUESTIONS} 題）`, kind: "lines" }],
  checkFields(fields) {
    const raw = Array.isArray(fields.questions) ? fields.questions : [];
    const questions = raw.filter((q) => typeof q === "string" && q.trim() !== "");
    if (questions.length === 0) return ["品牌問卷至少要有 1 題"];
    if (questions.length > MAX_QUESTIONS) return [`品牌問卷最多 ${MAX_QUESTIONS} 題`];
    return [];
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
    if (typeof minSpend !== "number" || !Number.isInteger(minSpend) || minSpend < 1) {
      return ["指定消費的最低消費金額至少 1 元"];
    }
    return [];
  },
};

export const taskTemplates: Record<string, TaskTemplate> = { survey, purchase };
