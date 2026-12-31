import { describe, expect, it } from "vitest";
import { isDefaultSurveyList, listSurveys, readSurveyFilters, surveyFilterQuery } from "./survey-list";

const survey = (id: string, brand: string, category: string, reward: number, pinned = false) =>
  ({ id, reward, placement: pinned ? "task-center-top" : null, brand: { id: brand, category: { id: category } } });
const surveys = [
  survey("a", "tea", "drinks", 30), survey("b", "bento", "dining", 50), survey("c", "bread", "bakery", 30, true), survey("d", "tea", "drinks", 80),
];
const ids = (query: string, recommended: string[] = []) =>
  listSurveys(surveys, readSurveyFilters(new URLSearchParams(query)), recommended).map((s) => s.id);

describe("U 問卷的篩選與排序", () => {
  it("品牌與品牌類別可以單獨或同時使用", () => {
    expect(ids("brand=tea")).toEqual(["a", "d"]);
    expect(ids("category=dining")).toEqual(["b"]);
    expect(ids("brand=tea&category=drinks")).toEqual(["a", "d"]);
    expect(ids("brand=tea&category=dining")).toEqual([]);
  });

  it("推薦：推薦的在前，再來是列表置頂與其他，每份剛好一次", () => {
    expect(ids("", ["d", "b"])).toEqual(["d", "b", "c", "a"]);
  });

  it("點數高到低：同點數維持推薦的順序，每份剛好一次", () => {
    expect(ids("sort=points", ["a"])).toEqual(["d", "b", "a", "c"]);
  });
});

describe("條件和網址互相轉換", () => {
  it("預設不寫進網址；寫進去的可以讀回來", () => {
    const filters = { brand: "tea", category: "drinks", sort: "points" } as const;
    expect(readSurveyFilters(new URLSearchParams(surveyFilterQuery(filters)))).toEqual(filters);
    expect(surveyFilterQuery(readSurveyFilters(new URLSearchParams("sort=unknown")))).toBe("");
  });

  it("沒有條件而且排序是推薦時，才是預設畫面", () => {
    expect(isDefaultSurveyList(readSurveyFilters(new URLSearchParams()))).toBe(true);
    for (const query of ["brand=tea", "category=drinks", "sort=points"]) expect(isDefaultSurveyList(readSurveyFilters(new URLSearchParams(query)))).toBe(false);
  });
});
