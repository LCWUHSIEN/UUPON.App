import { describe, expect, it } from "vitest";
import type { WeeklyHours } from "./hours";
import { searchOffers, type SearchInput, type SearchOffer, type SearchStore, type SearchTicket } from "./search";

const everyDay = (open: string, close: string): WeeklyHours => Array.from({ length: 7 }, () => ({ open, close }));

// 2026-12-20 是星期日；2026-12-21 是星期一
const xinyi: SearchStore = {
  id: "store-xinyi", name: "雲豆咖啡 信義店", address: "台北市信義區松仁路 100 號", brandId: "brand-cloudbean",
  lat: 25.0375, lng: 121.5683, hours: everyDay("07:30", "20:00"),
};
const daanHours = everyDay("09:00", "18:00");
daanHours[1] = null;
const daan: SearchStore = {
  id: "store-daan", name: "雲豆咖啡 大安店", address: "台北市大安區復興南路一段 200 號", brandId: "brand-cloudbean",
  lat: 25.0330, lng: 121.5436, hours: daanHours,
};
const brand = { id: "brand-cloudbean", name: "雲豆咖啡", categoryName: "咖啡" };
const latte: SearchOffer = {
  itemId: "item-latte", title: "雲豆咖啡燕麥拿鐵兌換券", kind: "coupon", pointCost: 40,
  description: "以燕麥奶製作的招牌拿鐵", brand, stores: [xinyi, daan],
};
const ticket = (overrides: Partial<SearchTicket> = {}): SearchTicket => ({
  id: "ticket-1", itemId: "item-latte", status: "unused", title: latte.title, kind: "coupon",
  description: latte.description, brand,
  stores: [xinyi, daan], ...overrides,
});
// 測試位置：信義區，距信義店約 0.4 公里、大安店約 2.2 公里
const xinyiArea = { lat: 25.0360, lng: 121.5650 };

function input(overrides: Partial<SearchInput> = {}): SearchInput {
  return {
    keyword: "", location: xinyiArea, radiusKm: 3, displayTime: "2026-12-20T10:00", balance: 0,
    offers: [latte], tickets: [], ...overrides,
  };
}

const statusAt = (results: ReturnType<typeof searchOffers>, storeId: string) =>
  results.find((r) => r.store.id === storeId)?.status;

describe("折抵搜尋：現在可用", () => {
  it("持有未使用票券，適用門市營業中且在範圍內，標示為現在可用", () => {
    const results = searchOffers(input({ tickets: [ticket()] }));
    expect(statusAt(results, "store-xinyi")).toBe("now-available");
  });
});

describe("折抵搜尋：需先兌券", () => {
  it("沒有票券、點數足夠時標示為需先兌券，不缺點數", () => {
    const [first] = searchOffers(input({ balance: 50 }));
    expect(first).toMatchObject({ status: "needs-ticket", pointsShort: 0 });
  });

  it("沒有票券、點數不足時仍標示為需先兌券，並註明還差幾點", () => {
    const [first] = searchOffers(input({ balance: 10 }));
    expect(first).toMatchObject({ status: "needs-ticket", pointsShort: 30 });
  });
});

describe("折抵搜尋：這些情況不會標示為現在可用（規格「折抵資格」）", () => {
  it("點數不足、沒有票券", () => {
    expect(statusAt(searchOffers(input({ balance: 0 })), "store-xinyi")).not.toBe("now-available");
  });

  it("持有票券但門市打烊：大安店週一公休，標示為門市打烊中", () => {
    const results = searchOffers(input({ tickets: [ticket()], displayTime: "2026-12-21T12:00", radiusKm: 5 }));
    expect(statusAt(results, "store-daan")).toBe("store-closed");
    expect(statusAt(results, "store-xinyi")).toBe("now-available");
  });

  it("持有票券但這間門市不在票券的適用門市裡，不算現在可用", () => {
    const results = searchOffers(input({ tickets: [ticket({ stores: [xinyi] })], radiusKm: 5 }));
    expect(statusAt(results, "store-daan")).toBe("needs-ticket");
  });

  it.each(["used", "expired"] as const)("票券狀態為 %s 時不算現在可用", (status) => {
    const results = searchOffers(input({ tickets: [ticket({ status })], balance: 0 }));
    expect(statusAt(results, "store-xinyi")).toBe("needs-ticket");
  });

  it("票券的品牌和門市目前所屬品牌不同時，不算現在可用", () => {
    const moved = { ...xinyi, brandId: "brand-other" };
    const results = searchOffers(input({ offers: [], tickets: [ticket({ stores: [moved] })] }));
    expect(results).toEqual([]);
  });
});

const beans: SearchOffer = {
  itemId: "item-beans", title: "雲豆咖啡季節單品豆", kind: "product", pointCost: 60,
  description: "每季更換的淺焙咖啡豆", brand, stores: [xinyi],
};
const bakeryStore: SearchStore = {
  id: "store-zhongshan", name: "麥穗烘焙所 中山店", address: "台北市中山區南京東路二段 50 號", brandId: "brand-wheat",
  lat: 25.0522, lng: 121.5320, hours: everyDay("08:00", "21:00"),
};
const bread: SearchOffer = {
  itemId: "item-bread", title: "酸種麵包兌換券", kind: "coupon", pointCost: 30, description: "長時間發酵的酸種麵包",
  brand: { id: "brand-wheat", name: "麥穗烘焙所", categoryName: "烘焙甜點" }, stores: [bakeryStore],
};
const ids = (results: ReturnType<typeof searchOffers>) => results.map((r) => `${r.itemId}@${r.store.id}`);

describe("折抵搜尋：測試位置與搜尋範圍", () => {
  it("只列出搜尋範圍內的門市，並附上距離", () => {
    const within3 = searchOffers(input({ offers: [latte, bread] }));
    expect(ids(within3)).toEqual(["item-latte@store-xinyi", "item-latte@store-daan"]);
    expect(within3[0].store.distanceKm).toBeCloseTo(0.37, 1);
    expect(ids(searchOffers(input({ offers: [latte, bread], radiusKm: 1 })))).toEqual(["item-latte@store-xinyi"]);
    expect(ids(searchOffers(input({ offers: [latte, bread], radiusKm: 5 })))).toContain("item-bread@store-zhongshan");
  });

  it("沒有經緯度的門市無法計算距離，不列出", () => {
    const noCoords = { ...daan, lat: null, lng: null };
    expect(ids(searchOffers(input({ offers: [{ ...latte, stores: [xinyi, noCoords] }] })))).toEqual(["item-latte@store-xinyi"]);
  });
});

describe("折抵搜尋：關鍵字", () => {
  it("比對優惠名稱、產品說明、品牌、類別、門市名稱與地址", () => {
    const search = (keyword: string) => ids(searchOffers(input({ offers: [latte, beans, bread], radiusKm: 5, keyword })));
    expect(search("拿鐵")).toEqual(["item-latte@store-xinyi", "item-latte@store-daan"]);
    expect(search("淺焙")).toEqual(["item-beans@store-xinyi"]);
    expect(search("烘焙甜點")).toEqual(["item-bread@store-zhongshan"]);
    expect(search("復興南路")).toEqual(["item-latte@store-daan"]);
  });

  it("以空白分開的每個詞都要命中，不分大小寫", () => {
    const shop = { ...latte, title: "Oat Latte 兌換券" };
    expect(ids(searchOffers(input({ offers: [shop], keyword: "latte 大安" })))).toEqual(["item-latte@store-daan"]);
  });

  it("沒有符合的優惠時回傳空清單", () => {
    expect(searchOffers(input({ offers: [latte, beans], keyword: "壽司" }))).toEqual([]);
  });
});

describe("折抵搜尋：排序", () => {
  it("現在可用 → 點數足夠的需先兌券 → 點數不足的需先兌券 → 門市打烊中，同類依距離由近到遠", () => {
    const monday = "2026-12-21T12:00";
    const results = searchOffers(input({
      offers: [beans, latte], balance: 50, displayTime: monday,
      tickets: [ticket({ itemId: "item-held", title: "已持有的優惠", stores: [daan, xinyi] })],
    }));
    expect(results.map((r) => [r.itemId, r.store.id, r.status])).toEqual([
      ["item-held", "store-xinyi", "now-available"],
      ["item-latte", "store-xinyi", "needs-ticket"],
      ["item-latte", "store-daan", "needs-ticket"],
      ["item-beans", "store-xinyi", "needs-ticket"],
      ["item-held", "store-daan", "store-closed"],
    ]);
  });
});

describe("折抵搜尋：已持有票券時，關鍵字比對以目前的優惠為準（審查發現）", () => {
  it("關鍵字只命中產品說明時，持有票券仍標示為現在可用", () => {
    const results = searchOffers(input({ tickets: [ticket()], keyword: "燕麥奶" }));
    expect(statusAt(results, "store-xinyi")).toBe("now-available");
  });

  it("商城改名後，用新名稱搜尋，持有舊名稱的票券仍標示為現在可用", () => {
    const renamed = { ...latte, title: "Oat Latte 兌換券" };
    const results = searchOffers(input({ offers: [renamed], tickets: [ticket()], keyword: "oat" }));
    expect(statusAt(results, "store-xinyi")).toBe("now-available");
  });

  it("商城移除某間門市後，票券快照裡的那間門市仍可使用", () => {
    const narrowed = { ...latte, stores: [xinyi] };
    const results = searchOffers(input({ offers: [narrowed], tickets: [ticket()], radiusKm: 5 }));
    expect(statusAt(results, "store-daan")).toBe("now-available");
  });

  it("需先兌券時，營業中的門市排在打烊的門市前面，即使打烊的比較近", () => {
    const monday = "2026-12-21T12:00";
    const nearDaan = { lat: 25.0335, lng: 121.5430 };
    const results = searchOffers(input({ balance: 50, displayTime: monday, location: nearDaan }));
    expect(results.map((r) => [r.store.id, r.store.openNow])).toEqual([["store-xinyi", true], ["store-daan", false]]);
  });
});

describe("折抵搜尋：類別篩選（供 AI 搜尋使用）", () => {
  it("指定類別時，只列出該類別品牌的優惠", () => {
    const coffee = ids(searchOffers(input({ offers: [latte, bread], radiusKm: 5, category: "咖啡" })));
    expect(coffee).toEqual(["item-latte@store-xinyi", "item-latte@store-daan"]);
    const bakery = ids(searchOffers(input({ offers: [latte, bread], radiusKm: 5, category: "烘焙甜點" })));
    expect(bakery).toEqual(["item-bread@store-zhongshan"]);
  });

  it("類別和關鍵字同時指定時，兩者都要符合", () => {
    expect(searchOffers(input({ offers: [latte, beans], category: "咖啡", keyword: "麵包" }))).toEqual([]);
  });
});
