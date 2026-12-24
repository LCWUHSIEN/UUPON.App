import type { NearbyOffer } from "./nearby";
import type { RedemptionItem } from "./redemption";

/** 兌換助理（ADR 0019）：AI 決定要查什麼，點數與組合一律由這裡計算。 */

/** 一次提問最多呼叫 AI 幾次；最後一次只能回答或反問 */
export const ASSISTANT_MAX_CALLS = 6;
/** 一次提問最久等多久（毫秒） */
export const ASSISTANT_TIMEOUT_MS = 30_000;
/** 追問時帶上最近幾輪對話 */
export const ASSISTANT_HISTORY_TURNS = 6;

/** 畫面上的範例提問。模擬 AI 只能回答這幾題。 */
export const assistantExamples = [
  "我的點數可以換什麼？",
  "三個人中午各吃一個便當，點數夠嗎？",
  "那至少留 50 點，怎麼換？",
] as const;

/** 提問時一併附給 AI 的附近品項數量；更多的要用工具查 */
export const ASSISTANT_NEARBY_ITEMS = 20;

export const assistantTools = ["member", "find-items", "calculate", "stores"] as const;
export type AssistantTool = (typeof assistantTools)[number];
export const assistantToolLabels: Record<AssistantTool, string> = {
  member: "點數與票券", "find-items": "附近品項", calculate: "點數組合", stores: "門市營業時間",
};

export interface ComboLine { itemId: string; quantity: number }

/** 組合的計算結果 */
export interface ComboQuote {
  total: number;
  /** 扣掉要保留的點數後，還能用的點數 */
  available: number;
  /** 差幾點；夠用時為 0 */
  short: number;
  /** 兌換後的餘額；點數不夠時為 null */
  balanceAfter: number | null;
  lines: { itemId: string; quantity: number; pointCost: number; subtotal: number; maxQuantity: number }[];
}

/** 計算一個組合要幾點、夠不夠。可用點數 = 餘額 − 要保留的點數。 */
export function quoteCombo(lines: (ComboLine & { pointCost: number })[], balance: number, reserve = 0): ComboQuote {
  const available = Math.max(0, balance - reserve);
  const total = lines.reduce((sum, l) => sum + l.pointCost * l.quantity, 0);
  const short = Math.max(0, total - available);
  return {
    total, available, short,
    balanceAfter: short === 0 ? balance - total : null,
    lines: lines.map(({ itemId, quantity, pointCost }) => ({
      itemId, quantity, pointCost, subtotal: pointCost * quantity, maxQuantity: Math.floor(available / pointCost),
    })),
  };
}

/** 每個品項都能兌換的門市 */
export function sharedStores(items: Pick<RedemptionItem, "stores">[]) {
  const [first, ...rest] = items;
  return first ? first.stores.filter((s) => rest.every((i) => i.stores.some((other) => other.id === s.id))) : [];
}

/** 點數不夠時，最多附上幾個替代組合 */
export const ASSISTANT_ALTERNATIVES = 4;

type ComboItem = Pick<RedemptionItem, "id" | "pointCost" | "stores">;

/**
 * 點數不夠時的替代組合：份數不變，每次只用一種較便宜的品項，從最貴的份數開始換，換到點數足夠為止。
 * 能在同一家店領齊的排前面，其次是換掉較少份的。適不適合會員由 AI 判斷。
 */
export function cheaperCombos(lines: ComboLine[], items: ComboItem[], available: number): ComboLine[][] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const cost = (id: string) => byId.get(id)!.pointCost;
  const units = lines.flatMap((l) => Array.from({ length: l.quantity }, () => l.itemId)).sort((a, b) => cost(b) - cost(a));
  const found = items.flatMap((cheaper) => {
    let total = units.reduce((sum, id) => sum + cost(id), 0);
    const next = [...units];
    let replaced = 0;
    while (total > available && replaced < units.length && cost(units[replaced]) > cheaper.pointCost) {
      total += cheaper.pointCost - cost(units[replaced]);
      next[replaced++] = cheaper.id;
    }
    if (total > available || replaced === 0) return [];
    const ids = [...new Set(next)].sort();
    return [{
      lines: ids.map((itemId) => ({ itemId, quantity: next.filter((id) => id === itemId).length })),
      sameStore: sharedStores(ids.map((id) => byId.get(id)!)).length > 0, replaced, total,
    }];
  });
  return found.sort((a, b) => Number(b.sameStore) - Number(a.sameStore) || a.replaced - b.replaced || b.total - a.total)
    .slice(0, ASSISTANT_ALTERNATIVES).map((f) => f.lines);
}

export interface QuotedNumbers { points: Set<number>; km: Set<number> }

/** 收集工具結果裡的數字；欄位名稱以 Km 結尾的是距離，件數不算點數 */
export function collectNumbers(value: unknown, into: QuotedNumbers = { points: new Set(), km: new Set() }, key = ""): QuotedNumbers {
  if (typeof value === "number") {
    if (key.endsWith("Km")) into.km.add(value);
    else if (!/quantity/i.test(key)) into.points.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => collectNumbers(v, into, key));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) collectNumbers(v, into, k);
  return into;
}

/** 會員自己說過的數字，回答時可以引用（例如「不是 10 點」） */
export const numbersIn = (text: string): number[] => (text.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** 回答裡的點數與距離，有哪些不是平台查到或算出的；「下午 3 點」這類時間不算點數 */
export function unsupportedNumbers(message: string, known: QuotedNumbers): string[] {
  const text = message.replace(/(\d),(?=\d{3})/g, "$1").replace(/(上午|下午|早上|中午|晚上|傍晚|凌晨)\s*\d{1,2}\s*點/g, "");
  return [...text.matchAll(/(\d+(?:\.\d+)?)\s*(點|公里)/g)]
    .filter(([, n, unit]) => !(unit === "點" ? known.points : known.km).has(Number(n)))
    .map(([, n, unit]) => `${n} ${unit}`);
}

/** 組合卡片 */
export interface AssistantCombo {
  id: string;
  lines: { itemId: string; title: string; quantity: number; subtotal: number }[];
  total: number;
  balance: number;
  balanceAfter: number;
  /** 可以一次領齊的門市；空的表示要跑不同門市 */
  sameStores: string[];
}

export interface AssistantReply {
  /** ask：需要會員補充；answer：回答 */
  kind: "ask" | "answer";
  message: string;
  balance: number;
  offers: NearbyOffer[];
  combos: AssistantCombo[];
  /** 這次查了哪些資料 */
  used: AssistantTool[];
}

/** 追問時由瀏覽器帶回的前幾輪對話；品項只帶代號，名稱與點數由伺服器重新查 */
export interface AssistantTurn {
  question: string;
  reply: string;
  itemIds: string[];
  combos: ComboLine[][];
}
