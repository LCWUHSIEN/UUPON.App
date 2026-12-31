import { COPY_MAX, copyLength, type CampaignDraft } from "./campaign";
import type { FieldSource, FieldSources } from "./campaign-sources";
import type { Giveaway } from "./giveaway";

/* 用關鍵字產生活動方案（ADR 0037）：AI 提案，這裡的規則檢查提案，並標明哪些內容是 AI 建議。 */

/** 一次產生幾個方案 */
export const CANDIDATE_COUNT = 3;
/** 文案字數可以設定的範圍；預設就是上限 */
export const COPY_LIMIT_MIN = 50;
export const COPY_LIMIT_MAX = COPY_MAX;
export const KEYWORDS_MAX = 200;
const NAME_MAX = 60;

export const copyStyles = { formal: "正式", lively: "活潑", brand: "品牌專屬" } as const;
export type CopyStyle = keyof typeof copyStyles;
export const copyStyleIds = Object.keys(copyStyles) as [CopyStyle, ...CopyStyle[]];

/** 方案的文字部分，用來比較方案是否不同 */
export interface CandidateText { angle: string; name: string; copy: string }

/** 品牌專屬要依品牌語氣寫，沒有填就不能選。可以選時回傳 null */
export const copyStyleProblem = (style: CopyStyle | null, brandVoice: string): string | null =>
  style === "brand" && brandVoice.trim() === "" ? "這個品牌沒有填寫品牌語氣，不能選「品牌專屬」。" : null;

interface RequiredFields {
  brandId: string; keywords: string; templateId: string; startDate: string | null; endDate: string | null; budget: number | null;
}
/** 還沒填的必填欄位名稱 */
export function missingRequired(brief: RequiredFields): string[] {
  const fields: [string, string | number | null][] = [
    ["合作品牌", brief.brandId], ["關鍵字", brief.keywords.trim()], ["任務模板", brief.templateId],
    ["開始日", brief.startDate], ["結束日", brief.endDate], ["預算", brief.budget],
  ];
  return fields.filter(([, value]) => value === null || value === "").map(([label]) => label);
}

/** 選填欄位留空時要先告知的事；都填了就回傳 null */
export function optionalGaps(brief: { reward: number | null; copyStyle: CopyStyle | null; giveaway: Giveaway | null }): { ai: string[]; noGiveaway: boolean } | null {
  const ai = [...(brief.reward === null ? ["會員回饋點數"] : []), ...(brief.copyStyle === null ? ["文案風格"] : [])];
  const noGiveaway = brief.giveaway === null;
  return ai.length > 0 || noGiveaway ? { ai, noGiveaway } : null;
}

/** 明確指贈品的說法，關鍵字寫了就要填贈品資訊 */
const giveawayWords = /贈品|贈禮|加贈|滿額贈|買.{0,3}送.|免費(?:送|贈|領|獲得|兌換)/g;
/** 可能是贈品的說法。送點數、送出、送給好友都不算 */
const giftLike = /贈送|好禮|小禮|禮物|禮品|伴手禮|[送贈](?!出|達|到|給|好友|朋友)[^，。、！？；\s]{0,8}(?:杯|袋|盒|包|瓶|組|貼紙|徽章|磁鐵|鑰匙圈|票|券)/g;

/** 送點數，例如「加贈 50 點」「免費送點數」。「點心」與「50 點的咖啡」不算 */
const givesPoints = /(?:滿額贈|加贈|贈送|免費(?:送|贈|領取?|獲得|兌換)|送|贈)(?:出|給)?(?:你|您|會員)?(?:最高|高達)?\s*(?:[\d,一二兩三四五六七八九十百千萬]+\s*(?:UUPON|UU)?\s*點|(?:UUPON|UU|紅利)?\s*點數)(?!心|的(?!回饋|獎勵|點數))/g;
/** 送點數不是贈品，檢查贈品前先拿掉 */
const withoutPoints = (text: string) => text.normalize("NFKC").replace(givesPoints, "");

export const keywordsPromiseGiveaway = (keywords: string): boolean => (withoutPoints(keywords).match(giveawayWords) ?? []).length > 0;

/** 文字裡提到的贈品；knownText 是使用者或平台自己寫的說法，不算 AI 加的 */
function giveawayMentions(text: string, knownText: string): string[] {
  const rest = withoutPoints(text);
  return [...(rest.match(giveawayWords) ?? []), ...(rest.match(giftLike) ?? []).filter((found) => !knownText.includes(found))];
}

export interface CandidateContext {
  copyLimit: number;
  giveaway: Giveaway | null;
  /** 點鑽人員填的回饋點數；null 表示由 AI 建議 */
  reward: number | null;
  brandVoice: string;
  keywords: string;
  /** 品牌名稱、任務模板與完成條件 */
  knownText: string;
}
export interface CandidateProblem { code: string; message: string }

/** 只看文字，標點與空白不同仍算相同 */
const plain = (text: string) => text.normalize("NFKC").replace(/[\p{P}\p{S}\s]/gu, "").toLowerCase();
const plainNumbers = (text: string) => text.normalize("NFKC").replace(/(\d),(?=\d{3})/g, "$1");
const numbersBefore = (text: string, unit: RegExp) => [...plainNumbers(text).matchAll(unit)].map((m) => Number(m[1]));

/** 文字寫的贈品份數：寫著「限量」「共」，或同一句前後提到贈品名稱。「1 份問卷」「2 份早餐」不算 */
function giveawayCounts(text: string, name: string): number[] {
  const giveawayName = plainNumbers(name);
  return plainNumbers(text).split(/[。！？；!?;\n]/).flatMap((sentence) => [...sentence.matchAll(/(\d+)\s*份/g)].filter((m) => {
    const before = sentence.slice(0, m.index);
    const after = sentence.slice(m.index + m[0].length).replace(/^\s*的?\s*/, "");
    if (after.startsWith(giveawayName)) return true;
    if (/^(?:品牌)?(?:問卷|調查|回覆|意見|心得|早餐|午餐|晚餐|餐|套餐)/.test(after)) return false;
    return before.includes(giveawayName) || /(?:限量|共|僅|只有)\s*$/.test(before);
  }).map((m) => Number(m[1])));
}

function reviewGiveawayMentions(text: string, { giveaway, keywords, knownText }: CandidateContext): CandidateProblem[] {
  const mentions = giveawayMentions(text, `${keywords} ${knownText}`);
  if (!giveaway) {
    return mentions.length > 0 ? [{ code: "giveaway-added", message: "這個活動沒有贈品，切入角度、標題與文案都不可以提到贈品" }] : [];
  }
  const renamed = mentions.length > 0 && !text.includes(giveaway.name);
  const recounted = giveawayCounts(text, giveaway.name).some((n) => n !== giveaway.quantity);
  return renamed || recounted
    ? [{ code: "giveaway-changed", message: `提到贈品時，名稱與數量要照填寫的寫：${giveaway.name}，共 ${giveaway.quantity} 份` }] : [];
}

/**
 * 檢查方案是否符合需求。產生時不合格就請 AI 修正一次；建立活動時再檢查一次。
 * kept 是「換一個版本」時保留或換掉的方案，新的要和它們不同。
 */
export function reviewCandidates(
  candidates: readonly (CandidateText & { reward: number; copyStyle: CopyStyle })[], context: CandidateContext, kept: readonly CandidateText[] = [],
): CandidateProblem[] {
  const problems = candidates.flatMap((c) => {
    const length = copyLength(c.copy);
    return [
      ...(copyLength(c.name) > NAME_MAX ? [{ code: "name-too-long", message: `標題最多 ${NAME_MAX} 字` }] : []),
      ...(length > context.copyLimit ? [{ code: "copy-too-long", message: `文案最多 ${context.copyLimit} 字，有一個方案寫了 ${length} 字` }] : []),
      ...reviewGiveawayMentions(`${c.angle}。${c.name}。${c.copy}`, context),
      ...(context.reward !== null && c.reward !== context.reward ? [{ code: "reward-changed", message: `獎勵必須是 ${context.reward} 點` }] : []),
      ...(numbersBefore(c.copy, /(?:獲得|得到|回饋|賺|拿到?|送|領取?)\s*(\d+)\s*點/g).some((n) => n !== c.reward)
        ? [{ code: "copy-reward", message: "文案寫的點數要和獎勵點數相同" }] : []),
      ...(copyStyleProblem(c.copyStyle, context.brandVoice) ? [{ code: "style-not-allowed", message: "這個品牌沒有品牌語氣，文案風格只能是正式或活潑" }] : []),
    ];
  });
  const all = [...kept, ...candidates];
  const repeated = (["angle", "name", "copy"] as const).some((key) =>
    candidates.some((c, i) => all.some((other, at) => at !== kept.length + i && plain(other[key]) === plain(c[key]))));
  if (repeated) problems.push({ code: "not-distinct", message: "每個方案的切入角度、標題與文案都要不同" });
  // 三個方案犯同樣的錯只說一次
  return problems.filter((p, i) => problems.findIndex((x) => x.message === p.message) === i);
}

const fromForm: FieldSource = { origin: "form", quote: null, reason: null };
const fromAi = (reason: string): FieldSource => ({ origin: "ai", quote: null, reason });

/** 每個欄位是表單填寫還是 AI 建議；hasTemplateFields 表示任務模板有專屬欄位 */
export function candidateSources(
  brief: { reward: number | null; copyStyle: CopyStyle | null; giveaway: Giveaway | null; publishDate: string | null },
  { placement }: Pick<CampaignDraft, "placement">, hasTemplateFields: boolean,
): FieldSources {
  return {
    brandId: fromForm, templateId: fromForm, startDate: fromForm, endDate: fromForm, budget: fromForm,
    ...(brief.publishDate !== null && { publishDate: fromForm }),
    ...(brief.giveaway !== null && { giveaway: fromForm }),
    reward: brief.reward === null ? fromAi("沒有填寫會員回饋點數") : fromForm,
    quota: fromAi("依預算與獎勵點數推算"),
    storeIds: fromAi("從品牌的門市挑選"),
    copyStyle: brief.copyStyle === null ? fromAi("沒有選擇文案風格") : fromForm,
    ...(hasTemplateFields && { templateFields: fromAi("依關鍵字與限制整理") }),
    ...(placement !== null && { placement: fromAi("依限制安排") }),
  };
}
