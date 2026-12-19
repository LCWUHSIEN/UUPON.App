# MVP 06 AI 搜尋交接

適用於 #7 搜尋比較，以及之後換成真實模型。設計原則見 [ADR 0006](adr/0006-ai-providers-behind-interfaces-with-mock-first.md)。#6 交付的是**模擬 AI**（規則對照）的 **AI 搜尋**。所有畫面與報告都必須標明「只驗證操作流程，不代表真實模型的成效」（規格補充說明）。

## 運作方式

1. 會員在 `/search` 的「AI 搜尋」模式輸入一句話，例如「我現在附近哪裡可以用點數折抵咖啡？」。
2. 伺服器把問句交給 AI（`src/server/ai/search-intent.ts` 的 `SearchIntentProvider`），AI 回傳搜尋條件：`{ category: string | null, keywords: string[] }`。
3. 輸出用 `searchIntentSchema`（`src/shared/schemas.ts`）檢查格式，類別也必須是既有的品牌類別。不符合就視為 **AI 失敗**。
4. 條件交給 #5 的 `searchOffers` 判定資格，規則與**關鍵字搜尋**完全相同（`AGENTS.md` R11）。
5. AI 沒有認得任何條件時（`understood: false`），不列出結果，提示會員換個說法或改用關鍵字搜尋。

## 模擬 AI（規則對照）

詞彙表寫在 `ruleBasedSearchIntent`：

- 類別：「咖啡、coffee、咖啡店、咖啡廳」→ 咖啡；「麵包、烘焙、甜點、蛋糕、吐司」→ 烘焙甜點；另有飲料、餐飲、生活零售。
- 商品關鍵字：拿鐵、燕麥、咖啡豆、單品豆、酸種。
- 其他詞（我、現在、附近、哪裡、可以、點數、折抵……）一律忽略。「附近」由畫面上的搜尋範圍決定。

所以它只認得表上的詞，換個說法（例如「想喝杯熱的」）就會「無法理解」。這是模擬 AI 的限制，不是規則的錯。

## AI 失敗與退路

- 管理端上方的「**模擬 AI 失敗**」開關（存在 `settings` 的 `ai_failure_simulated`）打開時，AI 搜尋回 503，代碼 `ai-unavailable`。
- AI 拋出錯誤、輸出格式不符、或回傳不存在的類別時，也回 503。
- 畫面顯示「AI 搜尋暫時無法使用」，並提供「改用關鍵字搜尋」按鈕。關鍵字搜尋不受影響。
- `npm run seed` 會把這個開關關閉。

## #7 搜尋比較

| 項目 | 關鍵字搜尋 | AI 搜尋 |
| --- | --- | --- |
| API | `GET /api/member/search?q=…&location=…&radius=…` | `GET /api/member/search/ai?question=…&location=…&radius=…` |
| 畫面網址（可重現） | `/search?mode=keyword&q=…&location=…&radius=…` | `/search?mode=ai&ask=…&location=…&radius=…` |
| 回傳 | `results` | `results`，另有 `ai: { provider, simulated, question, understood, intent }` |

兩者共用同一份資料、同一個**測試位置**、同一個**展示時間**（`PUT /api/settings/display-time`）與同一套規則。每題取 `results[0]` 判斷第一筆是否合格。

AI 搜尋每一題要分三種情況記錄，**不要混在一起**：

| 回應 | 記為 |
| --- | --- |
| 503（`ai-unavailable`） | AI 失敗 |
| 200，`ai.understood` 為 `false` | AI 無法理解。**不算**「正確回報無可用結果」，因為 AI 根本沒有搜尋 |
| 200，`ai.understood` 為 `true` | 正常作答：有結果就看第一筆是否合格；空清單才算「回報無可用結果」 |

模擬 AI 對詞彙表以外的問句一律回「無法理解」。如果把它當成「回報無可用結果」，無解題會自動全對，比較就失真了。報告要記下 `ai.provider` 與 `ai.simulated`，若為 `mock` / `true`，結論只能說流程可用。

## 之後換成真實模型

1. 在 `src/server/ai/` 新增一個實作 `SearchIntentProvider` 的模組，把問句與品牌類別清單送給模型，要求回傳上面那個 JSON 格式。`simulated` 設為 `false`。
2. 在 `createApp` 依伺服器端環境變數選擇供應商。API 金鑰只放在伺服器環境變數，不寫進程式碼、不送到瀏覽器（R10）。
3. 規則、畫面、資料庫都不用改。自動測試繼續用模擬 AI，結果才會穩定，也不需要金鑰。
4. 需要先決定模型供應商並準備金鑰。這個雲端開發環境目前無法連到外部 AI 服務，要另外開放。
