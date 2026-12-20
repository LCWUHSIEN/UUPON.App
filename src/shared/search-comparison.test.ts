import { describe, expect, it } from "vitest";
import { scoreOutcome, summarize, type Expectation, type ModeOutcome, type ScoredResult } from "./search-comparison";

const latteXinyi = { itemId: "latte", storeId: "xinyi", status: "now-available" as const };
const latteDaan = { itemId: "latte", storeId: "daan", status: "now-available" as const };
const answer: Expectation = { kind: "answer", acceptable: [latteXinyi, latteDaan] };
const none: Expectation = { kind: "none" };
const row = (key: { itemId: string; storeId: string; status: ScoredResult["status"] }, pointsShort = 0): ScoredResult => ({ ...key, pointsShort });
const results = (...rows: ScoredResult[]): ModeOutcome => ({ kind: "results", results: rows });

describe("搜尋比較：答案題（第一筆必須是會員現在就能採取行動、且在可接受清單內的結果）", () => {
  it("第一筆在可接受清單內（優惠、門市、狀態都相同）算合格", () => {
    expect(scoreOutcome(answer, results(row(latteDaan), row(latteXinyi)))).toBe("pass");
  });

  it("第一筆的狀態不同就不合格，即使優惠與門市相同", () => {
    expect(scoreOutcome(answer, results(row({ ...latteXinyi, status: "needs-ticket" }), row(latteDaan)))).toBe("fail");
  });

  it("只有第二筆合格，第一筆不在清單內，算不合格", () => {
    expect(scoreOutcome(answer, results(row({ itemId: "beans", storeId: "xinyi", status: "now-available" }), row(latteXinyi)))).toBe("fail");
  });

  it("沒有任何結果算不合格", () => {
    expect(scoreOutcome(answer, results())).toBe("fail");
  });

  it("需先兌券但點數不足的第一筆不合格，即使標註裡列了它", () => {
    const needs = { itemId: "latte", storeId: "xinyi", status: "needs-ticket" as const };
    const expectation: Expectation = { kind: "answer", acceptable: [needs] };
    expect(scoreOutcome(expectation, results(row(needs, 0)))).toBe("pass");
    expect(scoreOutcome(expectation, results(row(needs, 10)))).toBe("fail");
  });
});

describe("搜尋比較：無解題（結果裡沒有任何會員現在就能採取行動的項目，才算正確回報無可用結果）", () => {
  it("回傳空清單算正確", () => {
    expect(scoreOutcome(none, results())).toBe("pass");
  });

  it("只回傳門市打烊中、或點數不足的需先兌券，也算正確", () => {
    const closed = row({ itemId: "latte", storeId: "daan", status: "store-closed" });
    const short = row({ itemId: "beans", storeId: "xinyi", status: "needs-ticket" }, 50);
    expect(scoreOutcome(none, results(closed, short))).toBe("pass");
  });

  it("回傳任何現在可用、或點數足夠的需先兌券，算不正確", () => {
    expect(scoreOutcome(none, results(row(latteXinyi)))).toBe("fail");
    expect(scoreOutcome(none, results(row({ itemId: "latte", storeId: "xinyi", status: "needs-ticket" }, 0)))).toBe("fail");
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
