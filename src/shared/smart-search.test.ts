import { describe, expect, it } from "vitest";
import { smartSearch, type PastEntry, type SearchEntry } from "./smart-search";

const entry = (name: string, extra: Partial<SearchEntry<string>> = {}): SearchEntry<string> =>
  ({ value: name, name, details: [], brandId: "b-other", categoryId: "c-other", available: true, ...extra });
const past = (name: string, extra: Partial<PastEntry> = {}): PastEntry =>
  ({ kind: "task", name, details: [], brandId: "b-other", categoryId: "c-other", endedOn: "2026-11-30", ...extra });

const search = (q: string, input: Partial<Parameters<typeof smartSearch<string, string, string>>[0]> = {}) =>
  smartSearch<string, string, string>({ q, tasks: [], products: [], brands: [], past: [], ...input });

describe("智慧搜尋：關鍵字比對與分組", () => {
  it("每個詞都要符合，名稱或說明都算；不分大小寫與全形半形", () => {
    const tasks = [entry("雲豆咖啡新品", { details: ["品牌問卷"] }), entry("晴茶飲新品", { details: ["品牌問卷"] }), entry("App 體驗")];
    expect(search("咖啡　問卷", { tasks }).tasks).toEqual(["雲豆咖啡新品"]);
    expect(search("ａｐｐ", { tasks }).tasks).toEqual(["App 體驗"]);
  });

  it("現在能參加的在前，其次是名稱就符合的，其餘維持原本順序", () => {
    const tasks = [
      entry("已完成的拿鐵任務", { available: false }), entry("說明才有", { details: ["拿鐵"] }), entry("拿鐵問卷"), entry("拿鐵消費"),
    ];
    expect(search("拿鐵", { tasks }).tasks).toEqual(["拿鐵問卷", "拿鐵消費", "說明才有", "已完成的拿鐵任務"]);
  });

  it("上方說明只寫有結果的分組", () => {
    const found = search("茶", { tasks: [entry("茶")], brands: [entry("晴茶飲")] });
    expect(found.summary).toBe("找到 1 個任務、1 個品牌。");
    expect(found.missing).toBeNull();
  });
});

describe("智慧搜尋：找不到時的原因與相近項目", () => {
  it("活動已結束、商品超過兌換期限時寫出名稱與日期，並先列同品牌、再列同類別的項目", () => {
    const result = search("秋季", {
      past: [past("秋季回饋", { brandId: "b1", categoryId: "c1" }), past("秋季禮盒", { kind: "product", endedOn: "2026-12-01", brandId: "b2", categoryId: "c2" })],
      products: [entry("無關", { categoryId: "c9", brandId: "b9" }), entry("同類別", { categoryId: "c1" }), entry("同品牌", { brandId: "b1", categoryId: "c1" })],
    });
    expect(result.summary).toBe("找不到符合「秋季」的內容。");
    expect(result.missing?.reasons).toEqual(["「秋季禮盒」已在 2026-12-01 過了兌換期限。", "「秋季回饋」活動已在 2026-11-30 結束。"]);
    expect(result.missing?.related).toBe(true);
    expect(result.missing?.alternatives.products.slice(0, 2)).toEqual(["同品牌", "同類別"]);
    expect(result.missing?.alternatives.products).not.toContain("無關");
  });

  it("只符合部分文字時列為相近項目，不列現在不能參加的任務", () => {
    const result = search("雲豆拿鐵", {
      products: [entry("雲豆咖啡燕麥拿鐵兌換券"), entry("珍珠奶茶")],
      tasks: [entry("雲豆咖啡問卷", { available: false })],
    });
    expect(result.missing?.reasons).toEqual(["目前的任務、商品與品牌都沒有「雲豆拿鐵」。"]);
    expect(result.missing?.alternatives).toEqual({ tasks: [], products: ["雲豆咖啡燕麥拿鐵兌換券"], brands: [] });
  });

  it("完全沒有相近的項目時，改列其他項目並標明不是相近項目", () => {
    const result = search("火箭", { tasks: [entry("問卷")], products: [entry("a"), entry("b"), entry("c"), entry("d")] });
    expect(result.missing?.related).toBe(false);
    expect(result.missing?.alternatives).toEqual({ tasks: ["問卷"], products: ["a", "b", "c"], brands: [] });
  });

  it("找得到時不提已結束的活動", () => {
    expect(search("茶", { tasks: [entry("茶")], past: [past("舊的茶")] }).missing).toBeNull();
  });
});
