import { displayStatus } from "../shared/lifecycle";
import { redemptionKindLabels, type RedemptionItem } from "../shared/redemption";
import { smartSearchConditionSchema, type smartSearchAiSchema } from "../shared/schemas";
import {
  asksToCalculate, describeCondition, hasCondition, needsAi, smartSearch, smartSearchByCondition, type PastEntry, type SearchCondition,
} from "../shared/smart-search";
import { taskGrantEligibility } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import type { z } from "zod";
import { AiError, failAi, invalidOutput } from "./ai/failure";
import type { SmartSearchProvider } from "./ai/smart-search";
import { listCampaigns, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { isInvited } from "./invitations";
import { brandDirectory, memberCampaign, visibleCampaigns } from "./member";
import { grantUsage } from "./points";
import { expiredRedemptionItems, redemptionItems } from "./redemptions";
import { HttpError } from "./errors";
import { displayDate } from "./settings";

/** 收集會員看得到的任務、商品與品牌，以及可以說明原因的已結束項目 */
function searchable(db: Db, memberId: string, q: string) {
  return db.transaction(() => {
    const today = displayDate(db);
    const directory = brandDirectory(db);
    const brandById = new Map(directory.map((b) => [b.id, b]));
    const storesByBrand = new Map<string, string[]>();
    for (const s of db.prepare("SELECT brand_id AS brandId, name, address FROM stores").all() as { brandId: string; name: string; address: string }[]) {
      storesByBrand.set(s.brandId, [...(storesByBrand.get(s.brandId) ?? []), s.name, s.address]);
    }

    const taskText = (c: Campaign) => {
      const task = memberCampaign(db, c);
      const template = getTaskTemplate(c.templateId);
      return {
        task,
        text: {
          name: c.name, points: c.reward, isSurvey: Boolean(template?.survey), brandId: task.brand.id, categoryId: task.brand.category.id,
          details: [c.copy, task.brand.name, task.brand.category.name, template?.name ?? "", template?.requirement(c.templateFields) ?? "",
            ...task.stores.map((s) => s.name)],
        },
      };
    };
    const itemText = (item: RedemptionItem) => {
      const category = brandById.get(item.brand.id)?.category;
      return {
        name: item.title, points: item.pointCost, isSurvey: false, brandId: item.brand.id, categoryId: category?.id ?? "",
        details: [item.description, item.brand.name, category?.name ?? "", redemptionKindLabels[item.kind], ...item.stores.map((s) => s.name)],
      };
    };

    // 只有發布過、已經過了結束日的活動才說明原因；其他看不到的活動一律當作不存在。只給部分會員的，以結束當天判斷是不是對象
    const endedTasks = listCampaigns(db).flatMap((c): PastEntry[] =>
      c.endDate && displayStatus(c, today) === "ended" && isInvited(db, memberId, c, `${c.endDate}T23:59`)
        ? [{ kind: "task", endedOn: c.endDate, ...taskText(c).text }] : []);
    const expiredItems = expiredRedemptionItems(db).flatMap((item): PastEntry[] =>
      item.expiresOn ? [{ kind: "product", endedOn: item.expiresOn, ...itemText(item) }] : []);

    return {
      q,
      tasks: visibleCampaigns(db, memberId).map((c) => {
        const eligibility = taskGrantEligibility(c, today, grantUsage(db, memberId, c));
        const { task, text } = taskText(c);
        return { ...text, value: { ...task, eligibility }, available: eligibility === "eligible" || eligibility === "not-started" };
      }),
      products: redemptionItems(db).map((item) => ({ ...itemText(item), value: item, available: true })),
      brands: directory.map((b) => ({
        name: b.name, points: null, isSurvey: false, brandId: b.id, categoryId: b.category.id, value: b, available: true,
        details: [b.category.name, b.description, ...(storesByBrand.get(b.id) ?? [])],
      })),
      past: [...endedTasks, ...expiredItems],
    };
  })();
}

const found = (result: { tasks: unknown[]; products: unknown[]; brands: unknown[] }) => result.tasks.length + result.products.length + result.brands.length;

/** 智慧搜尋（關鍵字）：不呼叫 AI。needsAi 告訴畫面要不要接著請 AI 理解。 */
export function memberSmartSearch(db: Db, memberId: string, q: string) {
  const result = smartSearch(searchable(db, memberId, q));
  return { ...result, needsAi: needsAi(q, found(result)), needsCalculation: asksToCalculate(q) };
}

/** 交給 AI 參考的名稱數量上限，避免活動很多時送出太多文字 */
const NAMES_FOR_AI = 80;

/** 智慧搜尋（一句話）：AI 只把問句轉成條件，結果由平台查詢。AI 失敗時丟出 503，畫面保留關鍵字結果。提問不保存。 */
export async function memberSmartAiSearch(db: Db, memberId: string, provider: SmartSearchProvider, { q, condition: known }: z.infer<typeof smartSearchAiSchema>) {
  const input = searchable(db, memberId, q);
  const categories = db.prepare("SELECT id, name FROM categories ORDER BY sort_order").all() as { id: string; name: string }[];
  const context = {
    categories: categories.map((c) => c.name),
    brands: input.brands.map((b) => b.name),
    names: [...input.products, ...input.tasks].map((e) => e.name).slice(0, NAMES_FOR_AI),
  };
  /** 品牌與類別必須是平台有的 */
  const invented = ({ brand, category }: SearchCondition) =>
    brand !== null && !context.brands.includes(brand) ? "brand" : category !== null && !context.categories.includes(category) ? "category" : null;
  const understand = async (): Promise<SearchCondition> => {
    try {
      const parsed = smartSearchConditionSchema.safeParse(await provider.parse(q, context));
      if (!parsed.success) throw invalidOutput(parsed.error);
      const field = invented(parsed.data);
      if (field) throw new AiError("invalid-output", `${field}：不是平台既有的名稱`);
      return parsed.data;
    } catch (error) {
      failAi(db, error, { source: "smart-search", provider: provider.name, reasonFor: "member", message: "AI 暫時無法理解這句話，先列出關鍵字搜尋的結果。" });
    }
  };
  if (known && invented(known)) throw new HttpError(422, "搜尋條件不正確，請重新搜尋。");
  const condition = known ?? await understand();
  const ids = {
    brandId: input.brands.find((b) => b.name === condition.brand)?.brandId ?? null,
    categoryId: categories.find((c) => c.name === condition.category)?.id ?? null,
  };
  const understood = hasCondition(condition);
  const byKeyword = smartSearch(input);
  const byCondition = understood ? smartSearchByCondition(input, condition, ids) : byKeyword;
  return {
    // 依條件找不到、關鍵字卻找得到時，保留關鍵字的結果
    ...(found(byCondition) === 0 && found(byKeyword) > 0 ? byKeyword : byCondition),
    needsCalculation: condition.needsCalculation || asksToCalculate(q),
    ai: { provider: provider.name, simulated: provider.simulated, understood, condition, reading: describeCondition(condition) },
  };
}
