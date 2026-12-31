import { displayStatus } from "../shared/lifecycle";
import { redemptionKindLabels, type RedemptionItem } from "../shared/redemption";
import { smartSearch, type PastEntry } from "../shared/smart-search";
import { taskGrantEligibility } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { listCampaigns, type Campaign } from "./campaigns";
import type { Db } from "./db";
import { isInvited } from "./invitations";
import { brandDirectory, memberCampaign, visibleCampaigns } from "./member";
import { grantUsage } from "./points";
import { expiredRedemptionItems, redemptionItems } from "./redemptions";
import { displayDate } from "./settings";

/** 智慧搜尋（關鍵字）：收集會員看得到的任務、商品與品牌，交給共用規則比對。不呼叫 AI。 */
export function memberSmartSearch(db: Db, memberId: string, q: string) {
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
          name: c.name, brandId: task.brand.id, categoryId: task.brand.category.id,
          details: [c.copy, task.brand.name, task.brand.category.name, template?.name ?? "", template?.requirement(c.templateFields) ?? "",
            ...task.stores.map((s) => s.name)],
        },
      };
    };
    const itemText = (item: RedemptionItem) => {
      const category = brandById.get(item.brand.id)?.category;
      return {
        name: item.title, brandId: item.brand.id, categoryId: category?.id ?? "",
        details: [item.description, item.brand.name, category?.name ?? "", redemptionKindLabels[item.kind], ...item.stores.map((s) => s.name)],
      };
    };

    // 只有發布過、已經過了結束日的活動才說明原因；其他看不到的活動一律當作不存在。只給部分會員的，以結束當天判斷是不是對象
    const endedTasks = listCampaigns(db).flatMap((c): PastEntry[] =>
      c.endDate && displayStatus(c, today) === "ended" && isInvited(db, memberId, c, `${c.endDate}T23:59`)
        ? [{ kind: "task", endedOn: c.endDate, ...taskText(c).text }] : []);
    const expiredItems = expiredRedemptionItems(db).flatMap((item): PastEntry[] =>
      item.expiresOn ? [{ kind: "product", endedOn: item.expiresOn, ...itemText(item) }] : []);

    return smartSearch({
      q,
      tasks: visibleCampaigns(db, memberId).map((c) => {
        const eligibility = taskGrantEligibility(c, today, grantUsage(db, memberId, c));
        const { task, text } = taskText(c);
        return { ...text, value: { ...task, eligibility }, available: eligibility === "eligible" || eligibility === "not-started" };
      }),
      products: redemptionItems(db).map((item) => ({ ...itemText(item), value: item, available: true })),
      brands: directory.map((b) => ({
        name: b.name, brandId: b.id, categoryId: b.category.id, value: b, available: true,
        details: [b.category.name, b.description, ...(storesByBrand.get(b.id) ?? [])],
      })),
      past: [...endedTasks, ...expiredItems],
    });
  })();
}
