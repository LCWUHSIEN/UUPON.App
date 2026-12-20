import { describe, expect, it } from "vitest";
import { compareCandidates, matchesInterests, orderByRanking } from "./recommendation";

const tasks = [{ id: "bakery" }, { id: "coffee-survey" }, { id: "coffee-purchase" }];
const ids = (list: { id: string }[] | null) => list?.map((t) => t.id) ?? null;

describe("任務推薦：套用 AI 的排序（AI 只能排序候選任務）", () => {
  it("依 AI 給的順序排列候選任務", () => {
    expect(ids(orderByRanking(tasks, ["coffee-survey", "coffee-purchase", "bakery"])))
      .toEqual(["coffee-survey", "coffee-purchase", "bakery"]);
  });

  it("AI 漏掉的候選任務，依原本順序補在後面", () => {
    expect(ids(orderByRanking(tasks, ["coffee-purchase"]))).toEqual(["coffee-purchase", "bakery", "coffee-survey"]);
  });

  it("AI 給了不是候選的任務（例如不能參與的任務），視為輸出無效", () => {
    expect(orderByRanking(tasks, ["coffee-survey", "closed-campaign"])).toBeNull();
  });

  it("AI 重複列出同一個任務，視為輸出無效", () => {
    expect(orderByRanking(tasks, ["bakery", "bakery"])).toBeNull();
  });
});

describe("任務推薦：原始順序與興趣比對", () => {
  it("可參與的任務依活動開始日排列；同一天開始時依活動編號，不受中文排序影響", () => {
    const list = [
      { id: "campaign-b", name: "新品問卷", startDate: "2026-12-20" },
      { id: "campaign-a", name: "指定消費", startDate: "2026-12-20" },
      { id: "campaign-z", name: "麵包問卷", startDate: "2026-12-01" },
    ];
    expect([...list].sort(compareCandidates).map((t) => t.id)).toEqual(["campaign-z", "campaign-a", "campaign-b"]);
  });

  it("任務的品牌類別在會員的興趣裡，才算符合興趣", () => {
    expect(matchesInterests("coffee", ["coffee", "bakery"])).toBe(true);
    expect(matchesInterests("drinks", ["coffee"])).toBe(false);
    expect(matchesInterests("coffee", [])).toBe(false);
  });
});
