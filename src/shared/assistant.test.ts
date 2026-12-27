import { describe, expect, it } from "vitest";
import { cheaperCombos, collectNumbers, quoteCombo, falseOpenClaims, quantityMismatches, traitOrderProblem, sharedStores, unsupportedNumbers, useMeasureWord } from "./assistant";

const bento = { itemId: "bento", pointCost: 80 };
const latte = { itemId: "latte", pointCost: 40 };
const beans = { itemId: "beans", pointCost: 60 };

describe("點數組合", () => {
  it("三個便當 240 點，200 點還差 40 點，最多換兩個", () => {
    const quote = quoteCombo([{ ...bento, quantity: 3 }], 200);
    expect(quote).toMatchObject({ total: 240, available: 200, short: 40, balanceAfter: null });
    expect(quote.lines[0]).toMatchObject({ subtotal: 240, maxQuantity: 2 });
  });
  it("要保留的點數不能拿來換", () => {
    const lines = [{ ...latte, quantity: 1 }, { ...beans, quantity: 1 }];
    expect(quoteCombo(lines, 200, 80)).toMatchObject({ total: 100, available: 120, short: 0, balanceAfter: 100 });
    expect(quoteCombo(lines, 200, 120)).toMatchObject({ available: 80, short: 20, balanceAfter: null });
  });
  it("剛好用完可以換；保留的點數比餘額多時，可用點數是 0", () => {
    expect(quoteCombo([{ ...bento, quantity: 2 }, { ...latte, quantity: 1 }], 200)).toMatchObject({ short: 0, balanceAfter: 0 });
    expect(quoteCombo([{ ...latte, quantity: 1 }], 50, 80)).toMatchObject({ available: 0, short: 40 });
  });
  it("找出每個品項都能兌換的門市", () => {
    const at = (...ids: string[]) => ({ stores: ids.map((id) => ({ id, name: id, brandId: "b" })) });
    expect(sharedStores([at("xinyi", "daan"), at("xinyi")]).map((s) => s.id)).toEqual(["xinyi"]);
    expect(sharedStores([at("xinyi"), at("neihu")])).toEqual([]);
    expect(sharedStores([])).toEqual([]);
  });
});

describe("點數不夠時的替代組合", () => {
  const item = (id: string, pointCost: number, ...stores: string[]) => ({ id, pointCost, stores: stores.map((s) => ({ id: s, name: s, brandId: "b" })) });
  const items = [item("tea", 20, "shilin"), item("bento", 80, "neihu"), item("rice", 50, "neihu"), item("latte", 40, "xinyi"), item("beans", 60, "xinyi")];
  const text = (combos: { itemId: string; quantity: number }[][]) => combos.map((c) => c.map((l) => `${l.itemId}×${l.quantity}`).join("+"));

  it("份數不變，只換掉必要的份數；能在同一家店領齊的排前面", () => {
    expect(text(cheaperCombos([{ itemId: "bento", quantity: 3 }], items, 200))).toEqual(["bento×1+rice×2", "bento×2+latte×1", "bento×2+tea×1", "beans×2+bento×1"]);
  });
  it("可以多換幾份組合裡原本就有的品項", () => {
    expect(text(cheaperCombos([{ itemId: "bento", quantity: 2 }, { itemId: "rice", quantity: 1 }], items, 200))[0]).toBe("bento×1+rice×2");
  });
  it("換了也不夠，或本來就夠時，沒有替代組合", () => {
    expect(cheaperCombos([{ itemId: "bento", quantity: 20 }], items, 200)).toEqual([]);
    expect(cheaperCombos([{ itemId: "latte", quantity: 1 }], items, 200)).toEqual([]);
  });
});

describe("回答裡的數字", () => {
  const known = collectNumbers({ balance: 200, items: [{ pointCost: 40, distanceKm: 0.4, quantity: 3 }] });
  it("點數與距離都必須是平台查到的", () => {
    expect(unsupportedNumbers("你有 200 點，拿鐵 40點，距離 0.4 公里", known)).toEqual([]);
    expect(unsupportedNumbers("拿鐵 10 點，距離 2 公里，要換 3 點", known)).toEqual(["10 點", "2 公里", "3 點"]);
  });
  it("點數與距離不會互相混用；時間不算點數", () => {
    expect(unsupportedNumbers("距離 40 公里", known)).toEqual(["40 公里"]);
    expect(unsupportedNumbers("下午 3 點有營業，11:00 開門", known)).toEqual([]);
    expect(unsupportedNumbers("共 1,200 點", known)).toEqual(["1200 點"]);
  });
});

describe("推薦順序要符合會員明說的特性", () => {
  const latte = { title: "燕麥拿鐵", description: "以燕麥奶製作的招牌拿鐵" };
  const soup = { title: "味噌湯", description: "豆腐與海帶芽熱湯" };

  it("後面的品項寫明了會員要的特性、第一個沒有時指出來", () => {
    expect(traitOrderProblem("一碗熱的", [latte, soup])).toEqual({ trait: "熱", better: "味噌湯", first: "燕麥拿鐵" });
  });

  it("順序已經對、都沒有寫明、是排除條件或只有一個品項時不提醒", () => {
    expect(traitOrderProblem("一碗熱的", [soup, latte])).toBeNull();
    expect(traitOrderProblem("冰的飲料", [latte, soup])).toBeNull();
    expect(traitOrderProblem("不要熱的", [latte, soup])).toBeNull();
    expect(traitOrderProblem("咖啡", [latte, soup])).toBeNull();
    expect(traitOrderProblem("一碗熱的", [latte])).toBeNull();
  });
});

describe("沿用會員說的量詞", () => {
  it.each([
    ["幫我換 20 杯", "最多換 6 份，共 180 點。", "最多換 6 杯，共 180 點。"],
    ["四個人每人一杯", "換 4 份", "換 4 杯"],
    ["一杯茶和一碗飯", "共 2 份", "共 2 份"],
    ["有什麼可以換？", "換 2 份", "換 2 份"],
  ])("%s", (question, message, expected) => {
    expect(useMeasureWord(message, question)).toBe(expected);
  });
  it("票券的「張」也改成會員的量詞；會員說的就是「張」時不改", () => {
    expect(useMeasureWord("最多僅能兌換 6 張，共 180 點。", "幫我直接換 20 杯")).toBe("最多僅能兌換 6 杯，共 180 點。");
    expect(useMeasureWord("最多能換 6 張。", "我想換 20 張奶茶券")).toBe("最多能換 6 張。");
  });
});

describe("回答的文字要和平台資料一致", () => {
  const items = [["bento", "雞腿便當兌換券", 80], ["rice", "滷肉飯兌換券", 50], ["soup", "味噌湯兌換券", 15], ["tea", "珍珠奶茶兌換券", 30]]
    .map(([id, title, pointCost]) => ({ id: id as string, title: `好食堂${title}`, pointCost: pointCost as number, brand: { name: "好食堂" } }));
  const combo = (...lines: [string, number][]) => lines.map(([itemId, quantity]) => ({ itemId, quantity }));
  const card = combo(["bento", 1], ["rice", 2]);
  const check = (message: string, ...allowed: ReturnType<typeof combo>[]) => quantityMismatches(message, items, allowed);

  it("份數乘上點數和寫的總點數不同，就是不一致（2026-12-27 線上實測的兩個錯誤）", () => {
    expect(check("建議換 2 個雞腿便當搭配 2 碗滷肉飯，總計180點。", card)).toEqual(["「雞腿便當×2＋滷肉飯×2」是 260 點，不是 180 點"]);
    expect(check("可以改成 2 個雞腿便當搭配 1 個滷肉飯。", card)).toEqual(["「雞腿便當×2＋滷肉飯×1」不是平台算出並附上的組合"]);
    expect(check("改換 2 個便當加 2 碗滷肉飯，共 180 點。", card)).toHaveLength(1);
  });

  it("和計算結果相同的說法都接受，包含中文數字、×與先說不夠再說替代", () => {
    for (const message of [
      "3個雞腿便當需要240點，還差40點，建議改換1個雞腿便當和2碗滷肉飯，總計180點，剩20點。",
      "建議好食堂雞腿便當兌換券×1＋好食堂滷肉飯兌換券×2，總計180點。",
      "可以換一個雞腿便當和兩碗滷肉飯，共 180 點。",
      "雞腿便當1份和滷肉飯2份，總共只要180點。",
      "6 杯珍珠奶茶，每杯只要 30 點，總計 180 點。",
      "推薦雞腿便當與味噌湯，兩樣都在好食堂。",
      "三個人可以換 1 個便當加 2 碗滷肉飯，共 180 點。",
      "1 份炸物和 2 碗滷肉飯，共 180 點。",
    ]) expect(check(message, card, combo(["bento", 3])), message).toEqual([]);
  });

  it("還沒營業的門市不能說現在可以前往或營業中", () => {
    const neihu = { name: "好食堂 內湖店", openNow: false };
    const xinyi = { name: "雲豆咖啡 信義店", openNow: true };
    for (const message of ["餐具組在南港店，您現在就可以前往兌換。", "隨時可前往兌換。", "可在營業中的好食堂內湖店一次領齊。", "好食堂內湖店目前正常營業。"])
      expect(falseOpenClaims(message, [neihu]), message).toHaveLength(1);
    for (const message of ["內湖店目前尚未營業，11:00 開始營業。", "好食堂內湖店現在還沒營業，請 11:00 後再前往。", "目前不在營業中。", "營業時間為 11:00–20:00。"])
      expect(falseOpenClaims(message, [neihu]), message).toEqual([]);
    // 說的是有營業的那一家
    expect(falseOpenClaims("雲豆咖啡信義店目前營業中。好食堂內湖店 11:00 開門。", [neihu, xinyi])).toEqual([]);
    expect(falseOpenClaims("好食堂內湖店目前營業中。", [neihu, xinyi])).toHaveLength(1);
  });

  it("「11 點後」「11 點才營業」是時刻，不是捏造的點數", () => {
    const known = { points: new Set([40]), km: new Set<number>() };
    expect(unsupportedNumbers("等 11 點後再去，或 11點才營業、9 點半開門", known)).toEqual([]);
    expect(unsupportedNumbers("只要 11 點，或 111 點後再說", known)).toEqual(["11 點", "111 點"]);
  });
});
