import { describe, expect, it } from "vitest";
import { pickRecommendations, RECOMMENDATION_LIMIT } from "./recommendation";

const task = (id: string, categoryId: string, reward: number | null, extra: { isSurvey?: boolean } = {}) =>
  ({ id, isSurvey: true, reward, brand: { categoryId }, ...extra });
const ids = (list: { id: string }[]) => list.map((t) => t.id);
const tasks = [task("bakery", "bakery", 30), task("coffee-1", "coffee", 10), task("coffee-2", "coffee", 20), task("dining", "dining", 50), task("retail", "retail", 30)];

describe("任務推薦：挑選「為你推薦」的任務（ADR 0030）", () => {
  it("沒有偏好時點數高的在前，同點數維持原本順序，最多 3 個；每次結果都相同", () => {
    const result = ids(pickRecommendations(tasks, []));
    expect(result).toEqual(["dining", "bakery", "retail"]);
    expect(result).toHaveLength(RECOMMENDATION_LIMIT);
    for (let i = 0; i < 20; i++) expect(ids(pickRecommendations(tasks, []))).toEqual(result);
  });

  it("符合偏好的任務排在前面，不足 3 個時用其他任務補上，兩段都是點數高的在前", () => {
    expect(ids(pickRecommendations(tasks, ["coffee"]))).toEqual(["coffee-2", "coffee-1", "dining"]);
  });

  it("沒有設定點數的任務排在最後，也不會改動傳入的清單", () => {
    const list = [task("none", "bakery", null), task("some", "bakery", 5)];
    expect(ids(pickRecommendations(list, []))).toEqual(["some", "none"]);
    expect(ids(list)).toEqual(["none", "some"]);
  });

  it("問卷與其他任務各自挑選，各最多 3 個", () => {
    const list = [...tasks, ...tasks.map((t) => ({ ...t, id: `buy-${t.id}`, isSurvey: false }))];
    const result = pickRecommendations(list, []);
    expect(result.filter((t) => t.isSurvey)).toHaveLength(3);
    expect(result.filter((t) => !t.isSurvey)).toHaveLength(3);
  });
});
