import type { z } from "zod";
import { assistantExamples, type AssistantTool } from "../../shared/assistant";
import type { assistantStepSchema } from "../../shared/schemas";

type Step = z.input<typeof assistantStepSchema>;
export type AssistantToolCall = z.infer<typeof assistantStepSchema>["toolCalls"][number];

/** AI 把提問依語意拆出的條件 */
export type AssistantRequest = z.infer<typeof assistantStepSchema>["request"];

/** 每一步交給 AI 的內容。不含會員身分、座標與票券編號。 */
export interface AssistantStepInput {
  question: string;
  history: { question: string; reply: string; shownItems: { itemId: string; title: string }[]; shownCombos: { itemId: string; quantity: number }[][] }[];
  /** 展示時間與星期 */
  now: { time: string; weekday: string };
  currentLocation: string;
  pointBalance: number;
  /** 會員目前位置附近的品項與門市，由近到遠。先附上可以少查一次；換地區或品項太多時仍要用工具 */
  nearby: {
    radiusKm: number;
    /** 還有沒附上的品項 */
    hasMore: boolean;
    items: { itemId: string; title: string; description: string; pointCost: number; ticketExpiresOn: string | null; storeIds: string[] }[];
    stores: { storeId: string; name: string; address: string; distanceKm: number; openNow: boolean; hours: string }[];
  };
  categories: string[];
  /** 這次提問最近一次拆解出的條件；第一步是 null */
  understood: AssistantRequest;
  /** 這次提問到目前為止用過的工具與結果 */
  toolLog: { call: AssistantToolCall; result: unknown }[];
  /** 含這一次，還能呼叫幾次 AI；剩 1 次時只能回答或反問 */
  callsLeft: number;
  /** 上一步的輸出哪裡不符合規則；沒有問題時是 null */
  problem: string | null;
}

/**
 * 兌換助理的 AI（ADR 0019）：每一步決定要用哪些唯讀工具、反問會員，或是回答。
 * 點數、距離、營業狀態與組合由平台工具計算；AI 沒有兌換或贈送的工具。
 */
export interface RedemptionAssistantProvider {
  name: string;
  /** 是否為模擬 AI；為 true 時畫面必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應符合 assistantStepSchema */
  next(input: AssistantStepInput): Promise<unknown>;
}

/** 工具結果中模擬 AI 會用到的欄位（實際內容見 src/server/assistant.ts） */
interface FoundItem { itemId: string; title: string; pointCost: number; stores: { storeId: string }[] }
interface QuotedCombo { comboId: string | null; total: number; available: number; short: number; balanceAfter: number | null }

const tools = (...toolCalls: ({ tool: AssistantTool } & Partial<AssistantToolCall>)[]): Step => ({ action: "tools", toolCalls });
const BENTO = "redemption-haoshi-bento";
const RICE = "redemption-haoshi-rice";
const comboStep = (reservePoints: number) => tools({
  tool: "calculate", reservePoints,
  combos: [
    { lines: [{ itemId: BENTO, quantity: 3 }] },
    { lines: [{ itemId: BENTO, quantity: 1 }, { itemId: RICE, quantity: 2 }] },
    { lines: [{ itemId: RICE, quantity: 3 }] },
  ],
});

/** 模擬 AI：只演出畫面上的範例提問，沒有呼叫真實模型。數字都取自工具結果。 */
export const scriptedRedemptionAssistant: RedemptionAssistantProvider = {
  name: "mock",
  simulated: true,
  async next({ question, toolLog, now }): Promise<Step> {
    const result = <T>(tool: AssistantTool) => toolLog.findLast((entry) => entry.call.tool === tool)?.result as T;
    const example = assistantExamples.findIndex((q) => q === question.trim());
    if (example === 0) {
      if (toolLog.length === 0) return tools({ tool: "member" }, { tool: "find-items" });
      const { pointBalance } = result<{ pointBalance: number }>("member");
      const items = result<{ items: FoundItem[] }>("find-items").items.filter((i) => i.pointCost <= pointBalance);
      return {
        action: "answer",
        message: items.length ? `你有 ${pointBalance} 點，附近有 ${items.length} 項商品的點數足夠。想找吃的、喝的，還是日用品？` : `你有 ${pointBalance} 點，還不夠兌換附近的商品，可以先完成任務累點。`,
        cards: items.slice(0, 6).map((i) => ({ itemId: i.itemId, storeId: i.stores[0].storeId })),
      };
    }
    if (example > 0) {
      if (toolLog.length === 0) return tools({ tool: "find-items", category: "餐飲", at: `${now.time.slice(0, 10)}T12:00` });
      if (toolLog.length === 1) return comboStep(example === 2 ? 50 : 0);
      const { combos } = result<{ combos: QuotedCombo[] }>("calculate");
      const [three] = combos;
      const possible = combos.filter((c) => c.comboId);
      const lead = three.short ? `三個雞腿便當要 ${three.total} 點，可用 ${three.available} 點，還差 ${three.short} 點。` : `三個雞腿便當要 ${three.total} 點，點數足夠。`;
      return {
        action: "answer",
        message: lead + (possible.length ? "下面的換法點數足夠，三個人都有正餐，可以在同一家店領。" : "目前沒有適合三個人的換法，可以先完成任務累點。"),
        comboIds: possible.map((c) => c.comboId!),
      };
    }
    return { action: "ask", message: "目前是模擬 AI，只能回答畫面上的範例提問。請點選範例，或改用關鍵字搜尋。" };
  },
};
