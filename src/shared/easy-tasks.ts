import { getTaskTemplate } from "./templates";

/** 立即累點（ADR 0038）：最多幾個任務、問卷最多幾題才算容易完成 */
export const EASY_TASK_LIMIT = 2;
export const EASY_TASK_MAX_QUESTIONS = 5;

/** 任務要回答幾題；模板不含問卷時回傳 null */
export function surveyQuestionCount(templateId: string | null, fields: Record<string, unknown>): number | null {
  return getTaskTemplate(templateId)?.survey?.questions(fields).length ?? null;
}

interface Candidate {
  questionCount: number | null;
  reward: number | null;
  endDate: string | null;
}

/**
 * 從會員目前可以參與、還沒完成的任務挑出容易完成的：含問卷而且題數在上限以內。
 * 點數高的在前，同點數時題目少的在前，再相同時結束日近的在前。
 */
export function pickEasyTasks<T extends Candidate>(tasks: readonly T[]): T[] {
  return tasks
    .filter((t) => t.questionCount !== null && t.questionCount <= EASY_TASK_MAX_QUESTIONS)
    .sort((a, b) =>
      (b.reward ?? 0) - (a.reward ?? 0)
      || a.questionCount! - b.questionCount!
      || (a.endDate ?? "").localeCompare(b.endDate ?? ""))
    .slice(0, EASY_TASK_LIMIT);
}
