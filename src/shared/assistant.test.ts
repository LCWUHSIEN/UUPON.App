import { describe, expect, it } from "vitest";
import { cheaperCombos, collectNumbers, quoteCombo, sharedStores, unsupportedNumbers } from "./assistant";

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
