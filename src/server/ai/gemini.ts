import { ApiError, GoogleGenAI, type HttpOptions } from "@google/genai";
import { z } from "zod";
import { aiDraftProposalSchema, searchIntentSchema, surveySummarySchema, taskRankingSchema } from "../../shared/schemas";
import type { CampaignDraftProvider } from "./campaign-draft";
import type { SearchIntentProvider } from "./search-intent";
import type { SurveySummaryProvider } from "./survey-summary";
import type { TaskRankingProvider } from "./task-ranking";

/**
 * 以 Google Gemini API 實作四個 AI 介面（ADR 0008）。
 * 模型只負責理解與生成（AGENTS.md R11）；輸出仍由呼叫端以 Zod 與規則檢查，任何錯誤都視為 AI 失敗。
 */

/** 回傳符合 JSON schema 的內容。另外抽出來，測試時可以換成假的模型，不必連網。 */
export interface JsonModel {
  generate(request: { model: string; instruction: string; input: unknown; schema: z.ZodType }): Promise<unknown>;
}

export interface GeminiModels {
  /** 搜尋與排序：回應要快 */
  fast: string;
  /** 摘要與草稿：需要較多歸納 */
  smart: string;
}

/** 長度與數量上限會讓 Gemini 回報格式太複雜而拒絕；這些上限改由呼叫端的 Zod 檢查 */
const limitKeys = new Set(["$schema", "minLength", "maxLength", "minItems", "maxItems"]);

function withoutLimits(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withoutLimits);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => !limitKeys.has(key)).map(([key, value]) => [key, withoutLimits(value)]));
}

/** 交給 Gemini 的輸出格式：只描述欄位與型別，限制寫在提示詞，結果仍由 Zod 完整檢查 */
export function jsonSchemaFor(schema: z.ZodType) {
  return withoutLimits(z.toJSONSchema(schema));
}

/**
 * 每次嘗試等 10 秒，逾時或伺服器暫時錯誤最多重試 1 次（ADR 0008）。
 * 額度用完（429）與連不上網路不重試；這些錯誤都往外丟，由呼叫端轉成 AI 失敗。
 * timeoutMs 與 fetch 只給測試用，換成假的連線就不必連網。
 */
export function geminiJsonModel(apiKey: string, options: { timeoutMs?: number; fetch?: HttpOptions["fetch"] } = {}): JsonModel {
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: options.timeoutMs ?? 10_000,
      retryOptions: { attempts: 2, initialDelay: 1, httpStatusCodes: [408, 500, 502, 503, 504] },
      fetch: options.fetch,
    },
  });
  return {
    async generate({ model, instruction, input, schema }) {
      const response = await client.models.generateContent({
        model,
        contents: JSON.stringify(input),
        config: {
          systemInstruction: instruction,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchemaFor(schema),
        },
      });
      const text = response.text;
      if (!text) throw new Error("Gemini 沒有回傳內容");
      return JSON.parse(text);
    },
  };
}

/** 判斷是否為額度用完；只用於記錄，處理方式和其他 AI 失敗相同。 */
export const isQuotaExceeded = (error: unknown) => error instanceof ApiError && error.status === 429;

/** 記下失敗原因再往外丟：呼叫端只回 503，驗收時要靠這行分辨逾時、額度用完或拒絕回答 */
function logged(model: JsonModel): JsonModel {
  return {
    async generate(request) {
      try {
        return await model.generate(request);
      } catch (error) {
        const reason = isQuotaExceeded(error) ? "額度用完（429）" : error instanceof Error ? `${error.name}: ${error.message.slice(0, 200)}` : String(error);
        console.warn(`AI 失敗（gemini:${request.model}）：${reason}`);
        throw error;
      }
    },
  };
}

const baseInstruction = "你是 UUPON 點數平台的助理。只依提供的資料回答，使用繁體中文，只輸出符合指定格式的 JSON。";

/** 草稿的模板欄位由模板決定，不交給模型產生 */
const draftOutputSchema = aiDraftProposalSchema.omit({ templateFields: true });

export function geminiProviders(rawModel: JsonModel, models: GeminiModels) {
  const model = logged(rawModel);
  const providerInfo = (id: string) => ({ name: `gemini:${id}`, simulated: false });

  const searchIntent: SearchIntentProvider = {
    ...providerInfo(models.fast),
    parse: (question, { categories }) => model.generate({
      model: models.fast,
      instruction: `${baseInstruction}把會員的問句轉成搜尋條件。category 只能是 categories 其中之一，看不出類別就填 null。`
        + "keywords 只放問句中提到的具體商品或品項名稱（例如拿鐵、咖啡豆），最多 5 個，沒有就給空陣列。"
        + "店家種類或類別名稱（例如咖啡、咖啡店、餐廳）只用來判斷 category，不要放進 keywords。"
        + "英文或其他語言的商品名稱改成繁體中文的常用說法（例如 latte 寫成拿鐵）。不要判斷資格或營業狀態。",
      input: { question, categories },
      schema: searchIntentSchema,
    }),
  };

  const taskRanking: TaskRankingProvider = {
    ...providerInfo(models.fast),
    rank: (input) => model.generate({
      model: models.fast,
      instruction: `${baseInstruction}依會員的興趣排序任務，輸出所有任務的 id，每個恰好一次，越符合興趣越前面。不要新增或刪除任務。`,
      input,
      schema: taskRankingSchema,
    }),
  };

  const surveySummary: SurveySummaryProvider = {
    ...providerInfo(models.smart),
    summarize: (input) => model.generate({
      model: models.smart,
      instruction: `${baseInstruction}把問卷開放式回覆歸納成最多 10 個主要意見。title 用一句話寫出意見（最多 60 字），`
        + "responseIds 只能引用提供的回覆編號，每個意見至少引用一則。不要推測回覆者身分。",
      input,
      schema: surveySummarySchema,
    }),
  };

  const campaignDraft: CampaignDraftProvider = {
    ...providerInfo(models.smart),
    async generate(input) {
      const output = await model.generate({
        model: models.smart,
        instruction: `${baseInstruction}依品牌的行銷需求，草擬一個累點活動。name 最多 60 字，copy 是給會員看的文案（最多 300 字）。`
          + "會員要完成的任務就是 template.name 這個任務模板，copy 要寫明完成這個任務可獲得的點數，不要寫成其他任務（例如模板是問卷時，不要寫成消費或購買）。"
          + "storeIds 只能從 stores 選。reward 與 quota 要符合 constraints 裡寫的限制，沒寫時以 template.suggestedReward 為獎勵、"
          + "依預算推算名額。placement 是 home-featured（首頁精選）或 task-center-top（任務中心置頂）。",
        input,
        schema: draftOutputSchema,
      });
      // 形狀不對時原樣交給呼叫端檢查，視為 AI 失敗
      return output && typeof output === "object" ? { ...output, templateFields: input.template.draftFields } : output;
    },
  };

  return { searchIntent, taskRanking, surveySummary, campaignDraft };
}
