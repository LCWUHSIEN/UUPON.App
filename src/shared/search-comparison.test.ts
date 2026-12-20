import { describe, expect, it } from "vitest";
import { scoreOutcome, summarize, type Expectation, type ModeOutcome } from "./search-comparison";

const latteXinyi = { itemId: "latte", storeId: "xinyi", status: "now-available" as const };
const latteDaan = { itemId: "latte", storeId: "daan", status: "now-available" as const };
const answer: Expectation = { kind: "answer", acceptable: [latteXinyi, latteDaan] };
const none: Expectation = { kind: "none" };
const results = (...rows: { itemId: string; storeId: string; status: "now-available" | "needs-ticket" | "store-closed" }[]): ModeOutcome =>
  ({ kind: "results", results: rows });

describe("搜尋比較：答案題", () => {
  it("第一筆在可接受清單內（優惠、門市、狀態都相同）算合格", () => {
    expect(scoreOutcome(answer, results(latteDaan, latteXinyi))).toBe("pass");
  });

  it("第一筆的狀態不同就不合格，即使優惠與門市相同", () => {
    expect(scoreOutcome(answer, results({ ...latteXinyi, status: "needs-ticket" }, latteDaan))).toBe("fail");
  });

  it("只有第二筆合格，第一筆不在清單內，算不合格", () => {
    expect(scoreOutcome(answer, results({ itemId: "beans", storeId: "xinyi", status: "now-available" }, latteXinyi))).toBe("fail");
  });

  it("沒有任何結果算不合格", () => {
    expect(scoreOutcome(answer, results())).toBe("fail");
  });
});

describe("搜尋比較：無解題", () => {
  it("回傳空清單算正確回報無可用結果", () => {
    expect(scoreOutcome(none, results())).toBe("pass");
  });

  it("有任何結果都算不正確", () => {
    expect(scoreOutcome(none, results(latteXinyi))).toBe("fail");
  });
});

describe("搜尋比較：AI 的失敗與無法理解另外記錄", () => {
  it.each([answer, none])("無法理解不算合格，也不算正確回報無結果", (expectation) => {
    expect(scoreOutcome(expectation, { kind: "not-understood" })).toBe("not-understood");
  });

  it.each([answer, none])("AI 失敗另外記錄", (expectation) => {
    expect(scoreOutcome(expectation, { kind: "ai-failed" })).toBe("ai-failed");
  });
});

describe("搜尋比較：彙總", () => {
  it("分開統計答案題合格數、無解題正確數、無法理解與 AI 失敗", () => {
    const summary = summarize([
      { expectation: answer, score: "pass" },
      { expectation: answer, score: "fail" },
      { expectation: answer, score: "not-understood" },
      { expectation: none, score: "pass" },
      { expectation: none, score: "not-understood" },
      { expectation: none, score: "ai-failed" },
    ]);
    expect(summary).toEqual({
      answer: { total: 3, pass: 1 },
      none: { total: 3, pass: 1 },
      notUnderstood: 2,
      aiFailed: 1,
    });
  });
});
