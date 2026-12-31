/** 找不到時，每一組最多列出這麼多個相近項目；原因也最多寫這麼多條 */
export const ALTERNATIVE_LIMIT = 3;

interface Searchable {
  name: string;
  /** 名稱以外也會比對的文字：說明、品牌、類別、任務性質、門市等 */
  details: string[];
  /** 任務可得或商品所需的點數；品牌沒有點數 */
  points: number | null;
  isSurvey: boolean;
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

/**
 * 文字有沒有包含這個詞。連著打的「雲豆咖啡問卷」可以完整拆成兩字以上、而且都出現在文字裡的片段時也算。
 * 剩下任何一段對不上就不算，不會只憑部分文字相同就列出。
 */
function covers(text: string, term: string): boolean {
  if (text.includes(term)) return true;
  // reached[n]：前 n 個字可以完整拆開。每個位置只算一次，輸入再長也不會重複嘗試
  const reached = [true];
  for (let start = 0; start < term.length; start++) {
    if (!reached[start]) continue;
    for (let end = start + 2; end <= term.length && text.includes(term.slice(start, end)); end++) reached[end] = true;
  }
  return reached[term.length] ?? false;
}

const includesAll = (text: string, terms: string[]) => terms.every((term) => covers(normalize(text), term));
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

function closest<T>(entries: SearchEntry<T>[], score: (entry: Searchable) => number): T[] {
  return entries
    .map((entry) => ({ entry, score: entry.available ? score(entry) : 0 }))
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

/** 整理成畫面要的結果；沒有找到任何項目時，附上原因與相近項目 */
function toResult<T, P, B>(
  { q, tasks, products, brands }: SmartSearchInput<T, P, B>, found: SmartSearchGroups<T, P, B>,
  whenMissing: { ended: PastEntry[]; otherwise: string; score: (entry: Searchable) => number },
): SmartSearchResult<T, P, B> {
  if (!isEmpty(found)) {
    const counts = [[found.tasks.length, "個任務"], [found.products.length, "件商品"], [found.brands.length, "個品牌"]] as const;
    const summary = `找到 ${counts.filter(([n]) => n > 0).map(([n, unit]) => `${n} ${unit}`).join("、")}。`;
    return { q, ...found, summary, missing: null };
  }
  const { otherwise, score } = whenMissing;
  const ended = [...whenMissing.ended].sort((a, b) => b.endedOn.localeCompare(a.endedOn));
  const close = { tasks: closest(tasks, score), products: closest(products, score), brands: closest(brands, score) };
  const related = !isEmpty(close);
  return {
    q, ...found,
    summary: `找不到符合「${q}」的內容。`,
    missing: {
      reasons: ended.length > 0 ? ended.slice(0, ALTERNATIVE_LIMIT).map(reasonOf) : [otherwise],
      related,
      alternatives: related ? close : { tasks: first(tasks), products: first(products), brands: [] },
    },
  };
}

const termsOf = (text: string) => normalize(text).split(/\s+/).filter(Boolean);

/**
 * 智慧搜尋的關鍵字比對：以空白分開的每個詞都要符合。不呼叫 AI。
 * 呼叫端只能傳入會員現在看得到的項目；past 只能放會員以前看得到的，否則會透露不該公開的活動。
 */
export function smartSearch<T, P, B>(input: SmartSearchInput<T, P, B>): SmartSearchResult<T, P, B> {
  const { q, tasks, products, brands, past } = input;
  const terms = termsOf(q);
  const ended = past.filter((p) => matches(p, terms));
  return toResult(input, { tasks: find(tasks, terms), products: find(products, terms), brands: find(brands, terms) }, {
    ended, otherwise: `目前的任務、商品與品牌都沒有「${q}」。`, score: (entry) => closeness(entry, terms, ended),
  });
}

export const searchKinds = ["task", "product", "brand"] as const;
export type SearchKind = (typeof searchKinds)[number];

/** AI 從一句話轉出的條件（格式由 smartSearchConditionSchema 檢查）；null 與空陣列表示不限 */
export interface SearchCondition {
  kinds: SearchKind[];
  /** 只限制任務：true 只找問卷，false 不要問卷。沒有指定種類而填 true 時，只找問卷 */
  isSurvey: boolean | null;
  /** 既有的品牌名稱 */
  brand: string | null;
  /** 既有的品牌類別名稱 */
  category: string | null;
  /** 符合任一個就算 */
  keywords: string[];
  minPoints: number | null;
  maxPoints: number | null;
  /** 需要計算點數、份數或保留點數，要轉到兌換助理 */
  needsCalculation: boolean;
}

const pointsText = ({ minPoints: min, maxPoints: max }: SearchCondition) =>
  min !== null && max !== null ? (min === max ? `${min} 點` : `${min}–${max} 點`) : min !== null ? `${min} 點以上` : max !== null ? `${max} 點以內` : "";

const kindNames: Record<SearchKind, string> = { task: "任務", product: "商品", brand: "品牌" };

/** 要找的種類；空陣列表示不限 */
const kindsOf = ({ kinds, isSurvey }: SearchCondition): SearchKind[] => (kinds.length === 0 && isSurvey ? ["task"] : kinds);

/** 用文字說明 AI 理解到的條件；沒有任何條件時是空字串 */
export function describeCondition(condition: SearchCondition): string {
  const { isSurvey, brand, category, keywords } = condition;
  const kinds = kindsOf(condition);
  const taskName = isSurvey === null ? kindNames.task : isSurvey ? "問卷" : "問卷以外的任務";
  return [
    ...(kinds.length === 0 && isSurvey === false ? ["不含問卷"] : kinds.map((k) => (k === "task" ? taskName : kindNames[k]))),
    brand, category, keywords.map((k) => `「${k}」`).join(""), pointsText(condition),
  ].filter(Boolean).join("、");
}

/** 條件能不能用來查詢；看不出任何條件時，不能把全部項目當成答案 */
export const hasCondition = (condition: SearchCondition): boolean => describeCondition(condition) !== "";

/**
 * 依條件查詢。條件只用來篩選會員看得到的項目，結果內容一律來自平台資料。
 * ids 是條件裡品牌與類別名稱對應的編號，不限時是 null；以編號判斷，才不會混入說明裡剛好提到的其他項目。
 */
export function smartSearchByCondition<T, P, B>(
  input: SmartSearchInput<T, P, B>, condition: SearchCondition, ids: { brandId: string | null; categoryId: string | null },
): SmartSearchResult<T, P, B> {
  const { tasks, products, brands, past } = input;
  const { isSurvey, brand, category, minPoints, maxPoints } = condition;
  const kinds = kindsOf(condition);
  const keywords = condition.keywords.map(normalize);
  const hits = (e: Searchable) => keywords.filter((k) => matches(e, termsOf(k))).length;
  // 點數以外的條件；只差點數不符的項目當成相近項目
  const fits = (kind: SearchKind, e: Searchable) => (kinds.length === 0 || kinds.includes(kind))
    && (isSurvey === null || kind !== "task" || e.isSurvey === isSurvey)
    && (ids.brandId === null || e.brandId === ids.brandId) && (ids.categoryId === null || e.categoryId === ids.categoryId) && (keywords.length === 0 || hits(e) > 0);
  const inRange = (e: Searchable) => (minPoints === null && maxPoints === null)
    || (e.points !== null && e.points >= (minPoints ?? 0) && e.points <= (maxPoints ?? Infinity));
  const pick = <V,>(kind: SearchKind, entries: SearchEntry<V>[]) => entries.filter((e) => fits(kind, e) && inRange(e))
    .sort((a, b) => Number(b.available) - Number(a.available) || hits(b) - hits(a)).map((e) => e.value);

  const ended = past.filter((p) => fits(p.kind, p) && inRange(p));
  const nearlyFits = new Set<Searchable>([
    ...tasks.filter((e) => fits("task", e)), ...products.filter((e) => fits("product", e)), ...brands.filter((e) => fits("brand", e)),
  ]);
  const terms = [brand, category, ...keywords].flatMap((text) => (text ? termsOf(text) : []));
  return toResult(input, { tasks: pick("task", tasks), products: pick("product", products), brands: pick("brand", brands) }, {
    ended, otherwise: `目前沒有符合「${describeCondition(condition)}」的項目。`,
    // 有只差點數的項目時，只列那些
    score: (entry) => (nearlyFits.size > 0 ? Number(nearlyFits.has(entry)) : closeness(entry, terms, ended)),
  });
}

/** 看起來是一句話，不是關鍵字：有標點、疑問詞、想要或請求的說法，或寫了幾點 */
const sentencePattern = /[?!,。、]|什麼|哪[些裡個家種]|怎麼|多少|幾[個點份杯碗張]|有沒有|能不能|可以|可不可以|適合|推薦|幫我|我[想要的有們]|想[找要喝吃換買送看]|[嗎呢]$|\d+\s*點/;

/** 需不需要請 AI 理解：輸入一句話，或關鍵字沒有找到任何項目 */
export const needsAi = (q: string, found: number): boolean => found === 0 || sentencePattern.test(normalize(q));

/**
 * 明顯需要計算點數、份數或保留點數的說法。AI 漏報或失敗時，仍能轉到兌換助理。
 * 只寫點數範圍（20 點以內可以換的）或和點數無關的（剩幾天）不算。
 */
const calculationPattern = new RegExp([
  "夠不夠", "夠嗎", "夠用", "點數?不夠", "還差.{0,3}點",
  "[留剩]下?\\s*\\d+\\s*點", "剩下?(?:幾|多少)點", "最多(?:可以|能|可)?換", "換幾[個份杯碗張]",
  "[每一]人(?:各)?\\s*[一兩二三\\d]", "各\\s*[一兩二三\\d]", "點數.{0,4}(?:可以|能)換", "\\d+\\s*點(?:可以|能)換",
  "怎麼(?:換|組合|搭配)", "點數?.{0,4}組合",
].join("|"));
export const asksToCalculate = (q: string): boolean => calculationPattern.test(normalize(q));
