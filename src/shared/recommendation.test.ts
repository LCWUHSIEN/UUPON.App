import { describe, expect, it } from "vitest";
import { compareCandidates, HABIT_WINDOW, rankTasks } from "./recommendation";

const task = (id: string, categoryId: string, brandId: string, startDate = "2026-12-20") =>
  ({ id, startDate, brand: { id: brandId, categoryId, category: categoryId } });
const at = (categoryId: string, brandId: string) => ({ categoryId, brandId });
const tasks = [
  task("a-bakery", "bakery", "wheat"), task("b-coffee", "coffee", "bean"),
  task("c-dining", "dining", "rice"), task("d-dining", "dining", "noodle"),
];
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe("任務推薦：依興趣與使用習慣排序", () => {
  it("沒選興趣也沒有紀錄時維持原始順序，沒有推薦原因", () => {
    const ranked = rankTasks(tasks, [], []);
    expect(ids(ranked)).toEqual(["a-bakery", "b-coffee", "c-dining", "d-dining"]);
    expect(ranked.every((t) => t.reasons.length === 0)).toBe(true);
  });

  it("沒選興趣時，紀錄越多的類別越前面；同類別時，用過的品牌優先", () => {
    const ranked = rankTasks(tasks, [], [at("dining", "noodle"), at("dining", "noodle"), at("coffee", "bean")]);
    expect(ids(ranked)).toEqual(["d-dining", "c-dining", "b-coffee", "a-bakery"]);
    expect(ranked[0].reasons).toEqual(["你最近有 2 次「dining」的紀錄"]);
    expect(ranked[3].reasons).toEqual([]);
  });

  it("會員選的興趣排在習慣前面；興趣之間再依習慣排序", () => {
    const ranked = rankTasks(tasks, ["coffee", "bakery"], [at("dining", "rice"), at("dining", "rice"), at("coffee", "bean")]);
    expect(ids(ranked)).toEqual(["b-coffee", "a-bakery", "c-dining", "d-dining"]);
    expect(ranked[0].reasons).toEqual(["符合你的興趣「coffee」", "你最近有 1 次「coffee」的紀錄"]);
  });

  it("只看最近的紀錄，習慣改變後推薦會跟著改變", () => {
    const recent = Array.from({ length: HABIT_WINDOW }, () => at("coffee", "bean"));
    const ranked = rankTasks(tasks, [], [...recent, at("dining", "rice")]);
    expect(ranked.find((t) => t.id === "c-dining")!.reasons).toEqual([]);
  });
});

describe("任務推薦：原始順序", () => {
  it("可參與的任務依活動開始日排列；同一天開始時依活動編號，不受中文排序影響", () => {
    const list = [
      { id: "campaign-b", name: "新品問卷", startDate: "2026-12-20" },
      { id: "campaign-a", name: "指定消費", startDate: "2026-12-20" },
      { id: "campaign-z", name: "麵包問卷", startDate: "2026-12-01" },
    ];
    expect([...list].sort(compareCandidates).map((t) => t.id)).toEqual(["campaign-z", "campaign-a", "campaign-b"]);
  });
});
