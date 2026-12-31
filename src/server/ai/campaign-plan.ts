import { COPY_MAX } from "../../shared/campaign";
import type { AiPlannedCampaign, PlanField } from "../../shared/campaign-plan";
import type { TemplateField } from "../../shared/templates";

export type PlanFile = { name: string; kind: "text"; text: string } | { name: string; kind: "media"; mimeType: string; data: Uint8Array };

/**
 * 從文件產生活動的 AI（ADR 0028）：讀出文件裡的活動，選任務模板，並附上每個欄位的依據。
 * 依據由 src/shared/campaign-plan.ts 核對；輸出由呼叫端以 aiCampaignPlanSchema 檢查。
 */
export interface CampaignPlanProvider {
  name: string;
  /** 是否為模擬 AI；為 true 時畫面與活動紀錄必須標明「只驗證操作流程」 */
  simulated: boolean;
  generate(input: {
    today: string;
    note: string;
    files: PlanFile[];
    brands: { id: string; name: string; description: string; products: string[]; stores: { id: string; name: string }[] }[];
    templates: { id: string; name: string; requirement: string; maxDays: number; minReward: number; maxReward: number; fields: TemplateField[] }[];
  }): Promise<unknown>;
}

/** 模擬 AI 用關鍵字挑任務模板 */
const templateKeywords: [RegExp, string][] = [
  [/問卷|意見調查/, "survey"], [/離峰|平日下午/, "off-peak"], [/好久不見|回訪|沒來/, "win-back"],
  [/好友|分享|贈送/, "gift-share"], [/用券|核銷|兌換券/, "ticket-use"], [/消費|滿額/, "purchase"],
];

type Evidence = AiPlannedCampaign["evidence"][number];

/** 模擬 AI：以規則讀記事本與補充說明，沒有呼叫真實模型。每段文字（空行分隔，或表格的一列）是一個活動。 */
export const ruleBasedCampaignPlan: CampaignPlanProvider = {
  name: "mock",
  simulated: true,
  async generate({ today, note, files, brands, templates }) {
    const mentions = (text: string) => brands.filter((b) => text.includes(b.name));
    const blocks = files.flatMap((f) => f.kind === "text" ? f.text.split(/\n\s*\n/) : [])
      .flatMap((block) => block.split("\n").filter((line) => mentions(line).length > 0).length > 1 ? block.split("\n") : [block])
      .filter((block) => mentions(block).length > 0);
    const parts = blocks.length > 0 ? blocks.map((text) => ({ text, origin: "document" as const }))
      : mentions(note).length > 0 ? [{ text: note, origin: "note" as const }] : [];

    const campaigns: unknown[] = [];
    const skipped = files.filter((f) => f.kind === "media").map((f) => ({ title: f.name, reason: "模擬 AI 讀不到圖片與 PDF，只能讀記事本與補充說明。" }));
    for (const { text, origin } of parts) {
      const brand = mentions(text)[0];
      const templateId = templateKeywords.find(([pattern]) => pattern.test(text))?.[1];
      const template = templates.find((t) => t.id === templateId);
      if (!template) {
        skipped.push({ title: text.trim().split("\n")[0].slice(0, 60), reason: "看不出適合哪一種任務模板。" });
        continue;
      }
      const evidence: Evidence[] = [];
      const cite = (field: PlanField, from: Evidence["origin"], quote: string | null, reason: string | null = null) => evidence.push({ field, origin: from, quote, reason });
      cite("brandId", origin, brand.name);
      cite("templateId", "ai", null, `內容最符合「${template.name}」`);
      const named = brand.stores.filter((s) => text.includes(s.name.replace(brand.name, "").trim()));
      cite("storeIds", named.length > 0 ? origin : "ai", null, named.length > 0 ? null : "沒有指定門市，包含所有門市");
      // 只有一個活動時，補充說明的內容優先
      const find = (pattern: RegExp) => {
        const fromNote = parts.length === 1 ? note.match(pattern) : null;
        const match = fromNote ?? text.match(pattern);
        return match && { match, origin: fromNote ? "note" as const : origin };
      };
      const number = (field: "budget" | "reward" | "quota", pattern: RegExp) => {
        const found = find(pattern);
        if (!found) return null;
        cite(field, found.origin, found.match[0]);
        return Number(found.match[1].replaceAll(",", ""));
      };
      const date = (match: RegExpMatchArray, at: number) => {
        const [year, month, day] = match.slice(at, at + 3);
        const value = (y: number) => `${y}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
        const thisYear = Number(today.slice(0, 4));
        return year ? value(Number(year)) : value(thisYear) < today ? value(thisYear + 1) : value(thisYear);
      };
      const day = String.raw`(?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})`;
      const range = find(new RegExp(`${day}\\s*[~～–至到-]\\s*${day}`));
      const single = range ? null : find(new RegExp(day));
      if (range) for (const field of ["startDate", "endDate"] as const) cite(field, range.origin, range.match[0]);
      if (single) cite("startDate", single.origin, single.match[0]);
      const budget = number("budget", /預算[^\d\n]{0,4}([\d,]+)/);
      const reward = number("reward", /(?:獎勵|每人|送)[^\d\n]{0,4}([\d,]+)\s*點/);
      const quota = number("quota", /名額[^\d\n]{0,4}([\d,]+)/);
      campaigns.push({
        name: `${brand.name}${template.name}`.slice(0, 60),
        copy: `${template.requirement}${reward ? `可獲得 ${reward} 點。` : ""}`.slice(0, COPY_MAX),
        brandId: brand.id, storeIds: (named.length > 0 ? named : brand.stores).map((s) => s.id), templateId: template.id, templateFields: [],
        publishDate: null, startDate: range ? date(range.match, 1) : single ? date(single.match, 1) : null, endDate: range ? date(range.match, 4) : null,
        reward, quota, budget, placement: null, evidence,
      });
    }
    return { campaigns: campaigns.slice(0, 10), skipped };
  },
};
