import { GoogleGenAI, type HttpOptions } from "@google/genai";
import { z } from "zod";
import { aiDraftProposalSchema, searchIntentSchema, surveySummarySchema } from "../../shared/schemas";
import type { AiFailureReason } from "../../shared/system-issues";
import type { CampaignDraftProvider } from "./campaign-draft";
import { AiError } from "./failure";
import type { SearchIntentProvider } from "./search-intent";
import type { SurveySummaryProvider } from "./survey-summary";

/**
 * 以 Google Gemini API 實作三個 AI 介面（ADR 0008）。
 * 模型只負責理解與生成（AGENTS.md R11）；輸出仍由呼叫端以 Zod 與規則檢查，任何錯誤都視為 AI 失敗。
 */

/** 回傳符合 JSON schema 的內容。另外抽出來，測試時可以換成假的模型，不必連網。 */
export interface JsonModel {
  generate(request: { model: string; instruction: string; input: unknown; schema: z.ZodType }): Promise<unknown>;
}

export interface GeminiModels {
  /** 搜尋：回應要快 */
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
      if (!text) throw new AiError("no-answer", "Gemini 沒有回傳內容");
      return JSON.parse(text);
    },
  };
}

/** 依 HTTP 狀態或錯誤訊息判斷失敗原因；只用於記錄與提示，每種原因都走同樣的退路。 */
export function geminiFailureReason(error: unknown): AiFailureReason {
  if (error instanceof AiError) return error.reason;
  if (!(error instanceof Error)) return "unknown";
  const { status } = error as { status?: unknown };
  if (typeof status === "number") {
    if (status === 429) return "quota";
    // 金鑰無效時 Gemini 回 400，不是 401
    if (status === 401 || status === 403 || (status === 400 && /api key/i.test(error.message))) return "auth";
    if (status === 408 || status === 504) return "timeout";
    return status >= 500 ? "unavailable" : "unknown";
  }
  if (error instanceof SyntaxError) return "invalid-output";
  // SDK 會把原本的錯誤包成「exception AbortError: … sending request」
  const text = `${error.name} ${error.message}`;
  if (/abort|timeout|timed out/i.test(text)) return "timeout";
  return /fetch failed|network|ECONN|ENOTFOUND|EAI_AGAIN/i.test(text) ? "connection" : "unknown";
}

/** 整理失敗原因再往外丟，並寫到伺服器記錄 */
function logged(model: JsonModel): JsonModel {
  return {
    async generate(request) {
      try {
        return await model.generate(request);
      } catch (error) {
        const reason = geminiFailureReason(error);
        // JSON 解析錯誤的訊息會帶出模型輸出的片段，不保留
        const detail = error instanceof SyntaxError ? "回傳的內容不是有效的 JSON"
          : error instanceof Error ? `${error.name}: ${error.message.slice(0, 200)}` : String(error);
        console.warn(`AI 失敗（gemini:${request.model}）：${reason}，${detail}`);
        throw new AiError(reason, detail);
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

  const surveySummary: SurveySummaryProvider = {
    ...providerInfo(models.smart),
    summarize: (input) => model.generate({
      model: models.smart,
      instruction: `${baseInstruction}把問卷開放式回覆歸納成最多 10 個主要意見。title 用一句話寫出意見（最多 60 字）。`
        + "kind 是意見的性質：complaint（對現況不滿意）、suggestion（希望增加或調整）、praise（稱讚）。稱讚和不滿意不要放在同一個意見。"
        + "responseIds 列出所有提到這個意見的回覆編號，只能用提供的編號，至少一則。一則回覆提到多個意見時，每個意見都要引用。"
        + "只有一則提到的意見也要列出，不要遺漏；沒有表達意見的回覆不要引用。不要推測回覆者身分。",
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
          + "依預算推算名額。placement 是 home-featured（首頁精選）、task-center-top（列表置頂）或 recommended（為你推薦）；需求沒有提到為你推薦時，不要選 recommended。",
        input,
        schema: draftOutputSchema,
      });
      // 形狀不對時原樣交給呼叫端檢查，視為 AI 失敗
      return output && typeof output === "object" ? { ...output, templateFields: input.template.draftFields } : output;
    },
  };

  return { searchIntent, surveySummary, campaignDraft };
}
