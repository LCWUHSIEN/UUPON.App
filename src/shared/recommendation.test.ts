import { describe, expect, it } from "vitest";
import { pickRecommendations, RECOMMENDATION_LIMIT } from "./recommendation";

const task = (id: string, categoryId: string, extra: { isSurvey?: boolean } = {}) =>
  ({ id, isSurvey: true, brand: { categoryId }, ...extra });
const ids = (list: { id: string }[]) => list.map((t) => t.id);
const tasks = [task("bakery", "bakery"), task("coffee-1", "coffee"), task("coffee-2", "coffee"), task("dining", "dining"), task("retail", "retail")];
/** 可重現的亂數，每個 seed 是一次不同的隨機結果 */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const runs = Array.from({ length: 200 }, (_, i) => (i + 1) * 9_999_991);

describe("任務推薦：挑選「為你推薦」的任務", () => {
  it("沒有偏好時從全部任務隨機挑，每個任務都有機會出現，最多 3 個且不重複", () => {
    const results = runs.map((seed) => ids(pickRecommendations(tasks, [], seeded(seed))));
    for (const result of results) {
      expect(result).toHaveLength(RECOMMENDATION_LIMIT);
      expect(new Set(result).size).toBe(RECOMMENDATION_LIMIT);
    }
    expect(new Set(results.flat())).toEqual(new Set(ids(tasks)));
  });

  it("符合偏好的任務排在前面、順序隨機，不足 3 個時用其他任務隨機補上", () => {
    const results = runs.map((seed) => ids(pickRecommendations(tasks, ["coffee"], seeded(seed))));
    for (const result of results) expect(result.slice(0, 2).sort()).toEqual(["coffee-1", "coffee-2"]);
    expect(new Set(results.map((r) => r[0]))).toEqual(new Set(["coffee-1", "coffee-2"]));
    expect(new Set(results.map((r) => r[2]))).toEqual(new Set(["bakery", "dining", "retail"]));
  });

  it("問卷與其他任務各自挑選，各最多 3 個", () => {
    const list = [...tasks, ...tasks.map((t) => ({ ...t, id: `buy-${t.id}`, isSurvey: false }))];
    const result = pickRecommendations(list, [], seeded(1));
    expect(result.filter((t) => t.isSurvey)).toHaveLength(3);
    expect(result.filter((t) => !t.isSurvey)).toHaveLength(3);
  });
});
