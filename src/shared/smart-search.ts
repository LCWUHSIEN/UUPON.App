/** 找不到時，每一組最多列出這麼多個相近項目；原因也最多寫這麼多條 */
export const ALTERNATIVE_LIMIT = 3;

interface Searchable {
  name: string;
  /** 名稱以外也會比對的文字：說明、品牌、類別、任務性質、門市等 */
  details: string[];
  brandId: string;
  categoryId: string;
}

/** 會員現在看得到的一個項目；value 是要回傳給畫面的內容 */
export interface SearchEntry<T> extends Searchable {
  value: T;
  /** 會員現在能不能採取行動。不能的（例如已完成的任務）仍找得到，但排在後面，也不當成相近項目 */
  available: boolean;
}

/** 會員以前看得到、現在已經結束的項目，只用來說明找不到的原因 */
export interface PastEntry extends Searchable {
  kind: "task" | "product";
  endedOn: string;
}

export interface SmartSearchGroups<T, P, B> {
  tasks: T[];
  products: P[];
  brands: B[];
}

export interface SmartSearchResult<T, P, B> extends SmartSearchGroups<T, P, B> {
  q: string;
  /** 結果上方的一句說明 */
  summary: string;
  /** 找不到任何項目時的原因與替代項目；related 是 false 時，替代項目和關鍵字無關 */
  missing: { reasons: string[]; related: boolean; alternatives: SmartSearchGroups<T, P, B> } | null;
}

export interface SmartSearchInput<T, P, B> {
  q: string;
  tasks: SearchEntry<T>[];
  products: SearchEntry<P>[];
  brands: SearchEntry<B>[];
  past: PastEntry[];
}

/** 全形與半形、大小寫視為相同 */
const normalize = (text: string) => text.normalize("NFKC").toLowerCase();

const includesAll = (text: string, terms: string[]) => terms.every((term) => normalize(text).includes(term));
const matches = (entry: Searchable, terms: string[]) => includesAll([entry.name, ...entry.details].join(" "), terms);

/** 現在能採取行動的在前，其次是名稱就符合的；其餘維持原本順序 */
function find<T>(entries: SearchEntry<T>[], terms: string[]): T[] {
  const rank = (e: SearchEntry<T>) => (e.available ? 0 : 2) + (includesAll(e.name, terms) ? 0 : 1);
  return entries.filter((e) => matches(e, terms)).sort((a, b) => rank(a) - rank(b)).map((e) => e.value);
}

/** 相鄰兩個字的組合，用來找出只有部分文字相同的名稱 */
const pairs = (term: string) => {
  const chars = [...term];
  return chars.slice(1).map((char, i) => chars[i] + char);
};

/** 相近程度：同品牌、同類別（和已結束的項目相比）最優先，再看名稱有多少文字相同；0 表示不相近 */
function closeness(entry: Searchable, terms: string[], ended: PastEntry[]): number {
  const name = normalize(entry.name);
  const shared = new Set(terms.flatMap(pairs).filter((pair) => name.includes(pair))).size;
  const partial = terms.filter((term) => matches(entry, [term])).length;
  const kin = ended.some((p) => p.brandId === entry.brandId) ? 200 : ended.some((p) => p.categoryId === entry.categoryId) ? 100 : 0;
  return kin + shared + partial;
}

function closest<T>(entries: SearchEntry<T>[], terms: string[], ended: PastEntry[]): T[] {
  return entries
    .map((entry) => ({ entry, score: entry.available ? closeness(entry, terms, ended) : 0 }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, ALTERNATIVE_LIMIT)
    .map(({ entry }) => entry.value);
}

const first = <T>(entries: SearchEntry<T>[]): T[] =>
  entries.filter((e) => e.available).slice(0, ALTERNATIVE_LIMIT).map((e) => e.value);

const reasonOf = ({ kind, name, endedOn }: PastEntry) =>
  kind === "task" ? `「${name}」活動已在 ${endedOn} 結束。` : `「${name}」已在 ${endedOn} 過了兌換期限。`;

const isEmpty = (groups: SmartSearchGroups<unknown, unknown, unknown>) =>
  groups.tasks.length + groups.products.length + groups.brands.length === 0;

/**
 * 智慧搜尋的關鍵字比對：以空白分開的每個詞都要符合。不呼叫 AI。
 * 呼叫端只能傳入會員現在看得到的項目；past 只能放會員以前看得到的，否則會透露不該公開的活動。
 */
export function smartSearch<T, P, B>({ q, tasks, products, brands, past }: SmartSearchInput<T, P, B>): SmartSearchResult<T, P, B> {
  const terms = normalize(q).split(/\s+/).filter(Boolean);
  const found = { tasks: find(tasks, terms), products: find(products, terms), brands: find(brands, terms) };
  if (!isEmpty(found)) {
    const counts = [[found.tasks.length, "個任務"], [found.products.length, "件商品"], [found.brands.length, "個品牌"]] as const;
    const summary = `找到 ${counts.filter(([n]) => n > 0).map(([n, unit]) => `${n} ${unit}`).join("、")}。`;
    return { q, ...found, summary, missing: null };
  }

  const ended = past.filter((p) => matches(p, terms)).sort((a, b) => b.endedOn.localeCompare(a.endedOn));
  const close = {
    tasks: closest(tasks, terms, ended), products: closest(products, terms, ended), brands: closest(brands, terms, ended),
  };
  const related = !isEmpty(close);
  return {
    q, ...found,
    summary: `找不到符合「${q}」的內容。`,
    missing: {
      reasons: ended.length > 0 ? ended.slice(0, ALTERNATIVE_LIMIT).map(reasonOf) : [`目前的任務、商品與品牌都沒有「${q}」。`],
      related,
      alternatives: related ? close : { tasks: first(tasks), products: first(products), brands: [] },
    },
  };
}
