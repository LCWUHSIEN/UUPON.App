import { describe, expect, it } from "vitest";
import { pickEasyTasks, surveyQuestionCount } from "./easy-tasks";

const task = (id: string, reward: number, questionCount: number | null, endDate = "2027-01-31") =>
  ({ id, reward, questionCount, endDate });
const ids = (tasks: { id: string }[]) => tasks.map((t) => t.id);

describe("立即累點挑容易又高點數的任務", () => {
  it("只挑含問卷而且合計 5 題以內的任務", () => {
    expect(ids(pickEasyTasks([task("no-survey", 500, null), task("six", 200, 6), task("five", 10, 5)]))).toEqual(["five"]);
  });
  it("點數高的在前，同點數題目少的在前，再相同時結束日近的在前，最多兩個", () => {
    const tasks = [
      task("low", 10, 1), task("late", 50, 2, "2027-02-28"), task("long", 50, 4), task("soon", 50, 2, "2027-01-05"),
    ];
    expect(ids(pickEasyTasks(tasks))).toEqual(["soon", "late"]);
    expect(ids(pickEasyTasks([tasks[2]!, tasks[0]!]))).toEqual(["long", "low"]);
  });
});

describe("題數由任務模板描述決定", () => {
  it("問卷模板合計選擇題與開放式題目；沒有問卷的模板回傳 null", () => {
    expect(surveyQuestionCount("survey", { questions: ["甲"], openQuestions: ["乙", "丙"] })).toBe(3);
    expect(surveyQuestionCount("purchase", { minSpend: 100 })).toBeNull();
  });
});
