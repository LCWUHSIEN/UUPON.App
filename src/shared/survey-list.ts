/** U 問卷的篩選條件與排序，保存在網址。空字串是不限 */
export interface SurveyFilters {
  brand: string;
  category: string;
  sort: "recommended" | "points";
}

export const surveySorts: readonly { value: SurveyFilters["sort"]; label: string }[] = [
  { value: "recommended", label: "推薦" },
  { value: "points", label: "點數高到低" },
];

export const readSurveyFilters = (params: URLSearchParams): SurveyFilters => ({
  brand: params.get("brand") ?? "",
  category: params.get("category") ?? "",
  sort: params.get("sort") === "points" ? "points" : "recommended",
});

/** 接在網址後面的條件；全部是預設時是空字串 */
export function surveyFilterQuery({ brand, category, sort }: SurveyFilters): string {
  const params = new URLSearchParams();
  if (brand) params.set("brand", brand);
  if (category) params.set("category", category);
  if (sort !== "recommended") params.set("sort", sort);
  return params.size > 0 ? `?${params}` : "";
}

/** 沒有篩選也沒有改排序：分成「為你推薦」「精選」「更多問卷」；其他情況只顯示一份清單 */
export const isDefaultSurveyList = (filters: SurveyFilters): boolean => surveyFilterQuery(filters) === "";

interface Survey {
  id: string;
  reward: number | null;
  placement: string | null;
  brand: { id: string; category: { id: string } };
}

/**
 * 篩選或改排序後的單一清單，每份問卷剛好一次。
 * 推薦：依「為你推薦」的順序，再來是列表置頂，最後是其他，和預設畫面由上到下的順序相同。
 * 點數高到低：同點數時維持推薦的順序。
 */
export function listSurveys<T extends Survey>(surveys: readonly T[], filters: SurveyFilters, recommendedIds: readonly string[]): T[] {
  const rank = ({ id, placement }: T) => {
    const index = recommendedIds.indexOf(id);
    if (index >= 0) return index;
    return recommendedIds.length + (placement === "task-center-top" ? 0 : 1);
  };
  return surveys
    .filter(({ brand }) => (!filters.brand || brand.id === filters.brand) && (!filters.category || brand.category.id === filters.category))
    .sort((a, b) => (filters.sort === "points" ? (b.reward ?? 0) - (a.reward ?? 0) : 0) || rank(a) - rank(b));
}
