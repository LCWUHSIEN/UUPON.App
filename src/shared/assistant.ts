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
  const text = message.replace(/(\d),(?=\d{3})/g, "$1").replace(/(上午|下午|早上|中午|晚上|傍晚|凌晨)\s*\d{1,2}\s*點/g, "")
    // 「等 11 點後再去」「11 點才營業」說的是時刻，不是點數
    .replace(/(?<!\d)(?:1?\d|2[0-4])\s*點(?=\s*(?:半|整|以?後|之後|才?(?:開始)?(?:營業|開門|開店)))/g, "");
  return [...text.matchAll(/(\d+(?:\.\d+)?)\s*(點|公里)/g)]
    .filter(([, n, unit]) => !(unit === "點" ? known.points : known.km).has(Number(n)))
    .map(([, n, unit]) => `${n} ${unit}`);
}

type SpokenItem = Pick<RedemptionItem, "id" | "title" | "pointCost"> & { brand: { name: string } };

/** 品項在口語裡的叫法：去掉品牌與「兌換券」，「好食堂雞腿便當兌換券」就是「雞腿便當」 */
export const spokenName = (item: Pick<SpokenItem, "title" | "brand">) => item.title.replace(item.brand.name, "").replace("兌換券", "").trim();

const units = "(?:份|杯|碗|個(?!人)|張|套|瓶|包|本|組)";
const chineseDigits = "零一二三四五六七八九十";
const amount = "(\\d+|[一二兩三四五六七八九十])";
const toNumber = (text: string) => (text === "兩" ? 2 : chineseDigits.includes(text) ? chineseDigits.indexOf(text) : Number(text));
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const linesKey = (lines: ComboLine[]) => lines.map((l) => `${l.itemId}×${l.quantity}`).sort().join("+");

/** 會員用「杯」「碗」「個」問時，回答裡的「6 份」「6 張」改成「6 杯」；會員用了不只一種量詞就不改 */
export function useMeasureWord(message: string, question: string): string {
  const words = new Set([...question.matchAll(/(?:\d+|[一二兩三四五六七八九十幾])\s*(杯|碗|個(?!人)|張|套|瓶|包|本|組|份)/g)].map((m) => m[1]));
  const [word] = words;
  return words.size === 1 && word !== "份" ? message.replace(new RegExp(`${amount}(\\s*)[份張]`, "g"), `$1$2${word}`) : message;
}

/** 提問有沒有說到這個品項：全名或最後兩個字，例如「便當」 */
export const asksFor = (question: string, item: Pick<SpokenItem, "title" | "brand">) => question.includes(spokenName(item).slice(-2));

/**
 * 文字寫的份數與總點數，有沒有和平台的計算對不上。回傳每一處的說明；都相符就是空清單。
 * - 「2 個雞腿便當和 2 碗滷肉飯，總計 180 點」：份數乘上點數不是 180，不相符。
 * - 一句話並列兩種以上品項與份數時，必須是 allowed 裡的組合（附上的組合卡，或會員要的、點數不夠的組合）。
 * 只檢查寫得出品項名稱與份數的句子；其他寫法不猜。
 */
export function quantityMismatches(message: string, items: SpokenItem[], allowed: ComboLine[][]): string[] {
  const byName = new Map(items.map((i) => [spokenName(i), i]));
  // 簡稱：名稱最後 2、3 個字只屬於一個品項時也認得，例如「便當」「拿鐵」
  for (const length of [2, 3]) {
    for (const item of items) {
      const short = spokenName(item).slice(-length);
      if (!byName.has(short) && items.filter((i) => spokenName(i).endsWith(short)).length === 1) byName.set(short, item);
    }
  }
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|");
  const brands = [...new Set(items.map((i) => i.brand.name))].map(escaped).join("|");
  if (!names) return [];
  const token = new RegExp(
    `(?<!第)${amount}\\s*${units}\\s*的?(?:${brands})?\\s*的?(${names})`
    + `|(${names})(?:兌換券)?\\s*(?:[×xX*]\\s*(\\d+)|${amount}\\s*${units})`
    + `|(${amount}\\s*${units})`
    + "|(?<!還|再)(?:共|總計|合計|需要?|只要)\\s*(\\d+)\\s*點", "g");
  const known = new Set(allowed.map(linesKey));
  const found: string[] = [];
  for (const sentence of message.replace(/(\d),(?=\d{3})/g, "$1").split(/[。！？；\n]/)) {
    let group: ComboLine[] = [];
    /** 這一段還有認不出的品項與份數，不能下判斷 */
    let unsure = false;
    const describe = () => group.map((l) => `${spokenName(items.find((i) => i.id === l.itemId)!)}×${l.quantity}`).join("＋");
    const close = () => {
      if (!unsure && new Set(group.map((l) => l.itemId)).size > 1 && !known.has(linesKey(group))) found.push(`「${describe()}」不是平台算出並附上的組合`);
      group = [];
      unsure = false;
    };
    for (const [, before, name1, name2, times, after, other, , total] of sentence.matchAll(token)) {
      if (other !== undefined) {
        unsure = true;
        continue;
      }
      if (total === undefined) {
        const item = byName.get(name1 ?? name2)!;
        // 同一個品項又說了一次份數，是另一個換法
        if (group.some((l) => l.itemId === item.id)) close();
        group.push({ itemId: item.id, quantity: toNumber(before ?? times ?? after) });
        continue;
      }
      if (group.length === 0) continue;
      const costs = group.map((l) => ({ each: items.find((i) => i.id === l.itemId)!.pointCost, quantity: l.quantity }));
      // 寫的也可能是單價（「6 杯珍珠奶茶，每杯只要 30 點」）
      if (costs.some((c) => c.each === Number(total) && c.quantity > 1)) continue;
      const sum = costs.reduce((n, c) => n + c.each * c.quantity, 0);
      if (!unsure && sum !== Number(total)) {
        found.push(`「${describe()}」是 ${sum} 點，不是 ${total} 點`);
        group = [];
      } else close();
    }
    close();
  }
  return found;
}

/**
 * 把會員引去沒有營業的門市的說法。openNow 是現在有沒有營業；openThen 是會員要去的時間有沒有營業，省略就是現在。
 * 「現在可以前往」「隨時可去」看現在；「營業中」看會員要去的時間。
 */
export function falseOpenClaims(message: string, stores: { name: string; openNow: boolean; openThen?: boolean }[]): string[] {
  const compact = (text: string) => text.replace(/\s+/g, "");
  const nowClaim = /(?:隨時|現在|目前|立刻|馬上|立即)(?:就|都|即|便|也)?(?:可以?|能)(?:直接|自行)?(?:前往|過去|去|到店|領取)|隨時(?:都|皆)?(?:可以?|能)(?:直接|自行)?兌換|(?:現在|目前)(?:正在|正常)?(?:有)?營業(?!時間)/;
  const openClaim = /(?<!非|不在|未在|沒在|尚未|還沒)營業中/;
  return message.split(/[。！？；\n]/).map(compact).filter((sentence) => {
    const named = stores.filter((s) => sentence.includes(compact(s.name)));
    // 沒有寫出門市時，指的是推薦的門市；只要其中一家有營業，就不能斷定說錯
    const about = named.length ? named : stores;
    return about.length > 0 && ((nowClaim.test(sentence) && about.every((s) => !s.openNow)) || (openClaim.test(sentence) && about.every((s) => !(s.openThen ?? s.openNow))));
  });
}

/** 會員常明說、品項說明也會寫明的特性 */
const itemTraits = ["熱", "冰", "辣", "無糖", "素"];

/**
 * 會員要的特性（例如「熱的」），後面的推薦在名稱或說明寫明了，第一個卻沒有寫。
 * want 是 AI 拆解出的「想要的東西」，不是原話，所以「天氣好熱，想喝涼的」不會誤認；「不要辣」這類排除條件不比對。
 */
export function traitOrderProblem(want: string, items: { title: string; description: string }[]) {
  if (/不|別|沒有|避免/.test(want) || items.length < 2) return null;
  const has = (item: { title: string; description: string }, trait: string) => `${item.title}${item.description}`.includes(trait);
  for (const trait of itemTraits) {
    const better = want.includes(trait) && !has(items[0], trait) && items.find((item) => has(item, trait));
    if (better) return { trait, better: better.title, first: items[0].title };
  }
  return null;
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
