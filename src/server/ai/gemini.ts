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

/** Gemini 只接受 JSON Schema 的子集，去掉它不需要的 $schema 標頭 */
function jsonSchemaFor(schema: z.ZodType) {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema);
  return rest;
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
        + "keywords 只放問句中提到的商品或品項名稱（最多 5 個），沒有就給空陣列。不要判斷資格或營業狀態。",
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
