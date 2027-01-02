import { describe, expect, it } from "vitest";
import { asksToCalculate, describeCondition, needsAi, smartSearch, smartSearchByCondition, type PastEntry, type SearchCondition, type SearchEntry } from "./smart-search";

const entry = (name: string, extra: Partial<SearchEntry<string>> = {}): SearchEntry<string> =>
  ({ value: name, name, details: [], points: null, isSurvey: false, brandId: "b-other", categoryId: "c-other", available: true, ...extra });
const past = (name: string, extra: Partial<PastEntry> = {}): PastEntry =>
  ({ kind: "task", name, details: [], points: null, isSurvey: false, brandId: "b-other", categoryId: "c-other", endedOn: "2026-11-30", ...extra });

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
    const result = search("雲豆奶茶", {
      products: [entry("雲豆咖啡燕麥拿鐵兌換券"), entry("鄉村麵包")],
      tasks: [entry("雲豆咖啡問卷", { available: false })],
    });
    expect(result.missing?.reasons).toEqual(["目前的任務、商品與品牌都沒有「雲豆奶茶」。"]);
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

describe("智慧搜尋：連在一起的詞", () => {
  it("可以完整拆成兩字以上的片段，而且都符合時也找得到", () => {
    const tasks = [entry("新品", { details: ["雲豆咖啡", "品牌問卷"] })];
    expect(search("雲豆咖啡問卷", { tasks }).tasks).toEqual(["新品"]);
    expect(search("雲豆咖啡抽獎", { tasks }).tasks).toEqual([]);
    expect(search("雲問", { tasks }).tasks).toEqual([]);
  });
});

describe("智慧搜尋：最長的輸入", () => {
  it("重複的詞接上對不上的字，也不會讓比對卡住", () => {
    const tasks = [entry("新品", { details: ["雲豆咖啡的雲豆咖啡豆"] })];
    const start = performance.now();
    expect(search(`${"雲豆咖啡".repeat(24)}xyz`, { tasks }).tasks).toEqual([]);
    expect(performance.now() - start).toBeLessThan(500);
  }, 5000);
});

describe("智慧搜尋：什麼時候需要 AI、什麼時候轉到兌換助理", () => {
  it.each([["有哪些 50 點的問卷", true], ["想喝熱的", true], ["推薦適合送同事的東西", true], ["雲豆咖啡問卷", false], ["拿鐵", false], ["日日選物環保習慣", false]])(
    "%s：是一句話嗎？%s", (q, sentence) => {
      expect(needsAi(q, 1)).toBe(sentence);
      expect(needsAi(q, 0)).toBe(true);
    });

  it.each([["三個人各一個便當，點數夠嗎", true], ["留 50 點還能換什麼", true], ["200 點最多可以換幾杯奶茶", true], ["我的點數可以換什麼", true],
    ["200 點可以換什麼", true], ["還差幾點才能換拿鐵", true],
    ["20 點以內可以換到的東西", false], ["有什麼甜點可以換", false], ["剩幾天", false], ["剩多少名額", false], ["問卷還差幾份", false], ["組合", false], ["最多人換的商品", false],
    ["有哪些 50 點的問卷", false], ["便當", false], ["哪個問卷點數最多", false]])("%s：要計算點數嗎？%s", (q, expected) => expect(asksToCalculate(q)).toBe(expected));
});

describe("智慧搜尋：依 AI 轉出的條件查詢", () => {
  const none: SearchCondition = { kinds: [], isSurvey: null, brand: null, category: null, keywords: [], minPoints: null, maxPoints: null, needsCalculation: false };
  const tasks = [
    entry("A 問卷", { points: 50, isSurvey: true }), entry("B 問卷", { points: 30, isSurvey: true }), entry("C 消費", { points: 50 }),
  ];
  const products = [entry("拿鐵", { points: 50, details: ["咖啡"] }), entry("味噌湯", { points: 15 })];
  const brands = [entry("雲豆咖啡", { brandId: "b1" })];
  const ask = (condition: Partial<SearchCondition>, past: PastEntry[] = [], ids: { brandId: string | null; categoryId: string | null } = { brandId: null, categoryId: null }) =>
    smartSearchByCondition<string, string, string>({ q: "問句", tasks, products, brands, past }, { ...none, ...condition }, ids);

  it("50 點的問卷：只列出符合的問卷，不列其他任務、商品與品牌", () => {
    const result = ask({ kinds: ["task"], isSurvey: true, minPoints: 50, maxPoints: 50 });
    expect(result).toMatchObject({ tasks: ["A 問卷"], products: [], brands: [], missing: null });
    // AI 漏填種類時，條件本身也只有問卷符合
    expect(ask({ isSurvey: true, minPoints: 50, maxPoints: 50 })).toMatchObject({ tasks: ["A 問卷"], products: [], brands: [] });
  });

  it("關鍵字符合任一個就列出；有點數條件時不列品牌", () => {
    expect(ask({ keywords: ["味噌湯", "雲豆"] })).toMatchObject({ products: ["味噌湯"], brands: ["雲豆咖啡"] });
    expect(ask({ maxPoints: 20 })).toMatchObject({ tasks: [], products: ["味噌湯"], brands: [] });
  });

  it("沒有符合點數的項目時說明條件，並列出其他點數的同類項目", () => {
    const { missing } = ask({ kinds: ["task"], isSurvey: true, minPoints: 500 });
    expect(missing).toEqual({ reasons: ["目前沒有符合「問卷、500 點以上」的項目。"], related: true, alternatives: { tasks: ["A 問卷", "B 問卷"], products: [], brands: [] } });
  });

  it("符合的活動已結束時說明原因", () => {
    expect(ask({ keywords: ["秋季"] }, [past("秋季回饋")]).missing?.reasons).toEqual(["「秋季回饋」活動已在 2026-11-30 結束。"]);
  });

  it("是不是問卷只限制任務，不會排除會員要找的商品", () => {
    expect(ask({ kinds: ["product"], isSurvey: false })).toMatchObject({ tasks: [], products: ["拿鐵", "味噌湯"] });
    expect(ask({ kinds: ["product"], isSurvey: true })).toMatchObject({ tasks: [], products: ["拿鐵", "味噌湯"] });
    expect(ask({ kinds: ["task"], isSurvey: false })).toMatchObject({ tasks: ["C 消費"], products: [] });
    expect(describeCondition({ ...none, kinds: ["product"], isSurvey: false })).toBe("商品");
    expect(describeCondition({ ...none, kinds: ["task"], isSurvey: false })).toBe("問卷以外的任務");
  });

  it("品牌與類別以編號判斷，說明裡提到類別名稱的其他項目不算", () => {
    const items = [entry("美式", { categoryId: "coffee" }), entry("冬瓜茶", { categoryId: "drink", details: ["不含咖啡因"] })];
    const result = smartSearchByCondition<string, string, string>(
      { q: "咖啡類", tasks: [], products: items, brands: [], past: [] }, { ...none, category: "咖啡" }, { brandId: null, categoryId: "coffee" });
    expect(result.products).toEqual(["美式"]);
  });

  it("用文字說明條件", () => {
    expect(describeCondition({ ...none, kinds: ["task"], isSurvey: true, minPoints: 50, maxPoints: 50 })).toBe("問卷、50 點");
    expect(describeCondition({ ...none, kinds: ["product"], brand: "晴茶飲", category: "飲料", keywords: ["青茶"], maxPoints: 30 })).toBe("商品、晴茶飲、飲料、「青茶」、30 點以內");
    expect(describeCondition({ ...none, needsCalculation: true })).toBe("");
  });
});
