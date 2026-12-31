import type { Placement } from "../../shared/campaign";
import { copyLength } from "../../shared/campaign";
import type { CandidateText, CopyStyle } from "../../shared/campaign-candidates";
import type { Giveaway } from "../../shared/giveaway";

export interface CandidatesInput {
  /** 要提出幾個方案 */
  count: number;
  brief: {
    keywords: string; constraints: string; budget: number; startDate: string; endDate: string;
    reward: number | null; giveaway: Giveaway | null; copyLimit: number; copyStyle: CopyStyle | null;
  };
  brand: { id: string; name: string; voice: string };
  audience: { id: string; name: string } | null;
  stores: { id: string; name: string }[];
  template: { id: string; name: string; suggestedReward: number; requirement: string };
  /** 換一個版本時保留的方案，新的要和它們不同 */
  kept: CandidateText[];
  /** 換一個版本時要換掉的方案 */
  replaced: CandidateText | null;
  /** 上一次的輸出不合格時的修正說明 */
  problem?: string;
  /** 上一次不合格的方案 */
  previous?: CandidateText[];
}

/**
 * 活動方案的 AI：只負責依關鍵字提案（AGENTS.md R11、ADR 0006、0037）。
 * 字數、贈品、預算與發布由 src/shared/ 的規則決定。輸出由呼叫端以 aiCandidatesSchema 檢查。
 */
export interface CampaignCandidatesProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面與活動紀錄必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應符合 aiCandidatesSchema */
  generate(input: CandidatesInput): Promise<unknown>;
}

const numberAfter = (text: string, pattern: RegExp) => {
  const value = text.match(pattern)?.[1];
  return value === undefined ? undefined : Number(value);
};
const clip = (text: string, max: number) => [...text].slice(0, max).join("");

const angles = [
  { angle: "搶先體驗", title: "搶先體驗", lead: "想第一個知道嗎？" },
  { angle: "日常小確幸", title: "日常時光", lead: "替平凡的一天加點滋味。" },
  { angle: "分享想法", title: "聽你說說", lead: "你的感受對我們很重要。" },
  { angle: "朋友相聚", title: "一起來", lead: "約上朋友更有意思。" },
  { angle: "犒賞自己", title: "犒賞時刻", lead: "辛苦了，對自己好一點。" },
  { angle: "探索新鮮事", title: "新鮮探索", lead: "換個口味，發現新的喜好。" },
];
const openings: Record<CopyStyle, string> = { formal: "誠摯邀請您。", lively: "快來！", brand: "" };

/** 模擬 AI：以規則組出方案，沒有呼叫真實模型。 */
export const ruleBasedCampaignCandidates: CampaignCandidatesProvider = {
  name: "mock",
  simulated: true,
  async generate({ count, brief, brand, stores, template, kept, replaced }) {
    const { constraints } = brief;
    const reward = brief.reward ?? numberAfter(constraints, /獎勵\s*(\d+)\s*點/) ?? template.suggestedReward;
    const quota = numberAfter(constraints, /名額\s*(\d+)/) ?? Math.max(1, Math.floor(brief.budget / Math.max(1, reward)));
    const named = stores.filter((s) => constraints.includes(s.name.replace(brand.name, "").trim().replace(/店$/, "")));
    const wanted = `${brief.keywords}${constraints}`;
    const placement: Placement | null = /首頁/.test(wanted) ? "home-featured" : /置頂/.test(wanted) ? "task-center-top" : null;
    const copyStyle = brief.copyStyle ?? "lively";
    // 換一個版本時從被換掉的角度往後輪，連按幾次會看到不同的角度
    const start = angles.findIndex((a) => a.angle === replaced?.angle) + 1;
    const used = new Set([...kept, ...(replaced ? [replaced] : [])].map((c) => c.angle));
    const picked = [...angles.slice(start), ...angles.slice(0, start)].filter((a) => !used.has(a.angle)).slice(0, count);
    return {
      candidates: picked.map(({ angle, title, lead }) => {
        // 完成任務與點數一定要寫；其他句子放得下才加
        let copy = `完成${template.name}可獲得 ${reward} 點。`;
        for (const sentence of [lead, openings[copyStyle], `${clip(brief.keywords, 60)}。`]) {
          if (copyLength(sentence + copy) <= brief.copyLimit) copy = sentence + copy;
        }
        const extra = brief.giveaway ? `另有${brief.giveaway.name}，共 ${brief.giveaway.quantity} 份。` : "";
        if (copyLength(copy + extra) <= brief.copyLimit) copy += extra;
        return {
          angle, name: clip(`${title}｜${brand.name}${clip(brief.keywords, 20)}`, 60), copy,
          copyStyle, storeIds: (named.length > 0 ? named : stores).map((s) => s.id), reward, quota, placement,
        };
      }),
    };
  },
};
