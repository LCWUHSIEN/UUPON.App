# MVP 08 任務推薦交接

> 2026-12-23 起推薦改用規則排序，不再呼叫 AI，也加入了使用習慣，見 [ADR 0016](adr/0016-rule-based-task-recommendation.md)。以下是 #8 交付當時的做法，留作紀錄。

適用於 #12 交付證據，以及之後換成真實模型。設計原則依 [ADR 0006](adr/0006-ai-providers-behind-interfaces-with-mock-first.md)：AI 透過介面接入，首版用**模擬 AI**，並保留失敗退路。

## 運作方式

1. 會員在活動、U 問卷的「為你推薦」或「個人」勾選**興趣**（品牌類別），存在 migration 006 的 `member_interests`。
2. 伺服器先依平台規則找出**可參與的任務**：`taskGrantEligibility` 判定可領點（會員端看得到、沒領過、名額與預算還夠）。原始順序由 `compareCandidates` 決定：依活動開始日、再依活動編號，不受活動更新時間或系統語系影響。
3. 可參與的任務交給 AI（`src/server/ai/task-ranking.ts` 的 `TaskRankingProvider`）排序。輸出用 `taskRankingSchema` 與 `orderByRanking`（`src/shared/recommendation.ts`）檢查：只能包含可參與的任務、不能重複；AI 漏掉的依原順序補在後面。
4. 回傳的每個任務附上資格、完成條件、獎勵與「是否符合興趣」。完成條件由任務模板的 `requirement` 提供，和任務頁顯示的文字相同；點「查看任務」進入 #2 的任務頁。

## AI 說明（規格要求的工具、資料來源、輸入、輸出與失敗處理）

| 項目 | 內容 |
| --- | --- |
| 工具 | 模擬 AI `ruleBasedTaskRanking`（規則對照），沒有呼叫真實模型 |
| 資料來源 | 示範資料的活動與品牌類別（`src/server/seed.ts`）、會員選擇的興趣（`member_interests`） |
| 輸入 | 會員的興趣（類別編號與名稱）、可參與任務的編號、名稱與類別 |
| 輸出 | 任務編號的排序清單，經 Zod 與 `orderByRanking` 檢查 |
| 失敗處理 | 回 503，畫面提示並保留一般任務清單（見下一節） |

模擬 AI 的規則：類別符合興趣的任務排前面，其餘維持原順序，比對規則與「是否符合興趣」共用 `matchesInterests`。畫面標明「目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效」。

## 推薦失敗

管理端「模擬 AI 失敗」開關（與 #6 共用）打開時，或 AI 拋出錯誤、輸出格式不符、排出不能參與的任務時，`GET /api/member/recommendations` 回 503（`ai-unavailable`）。畫面提示「推薦暫時無法提供，以下為一般任務清單」，**一般任務清單**與任務中心置頂照常顯示。

## API

| API | 用途 |
| --- | --- |
| `GET /api/member/interests` | 類別清單與會員已選的興趣 |
| `PUT /api/member/interests` | `{ "categoryIds": ["coffee"] }`，最多 10 個；不存在的類別回 422 |
| `GET /api/member/recommendations` | `{ ai, interests, tasks }`；失敗時 503 |

## 換成真實模型

新增一個實作 `TaskRankingProvider` 的模組，經由 `createApp` 的 `taskRanking` 選項接入。可參與與否仍由規則決定，模型只能排序；規則、畫面與資料庫都不用改。

注意：「為你推薦」只列符合興趣的任務（`matched`），是依規則（`matchesInterests`）判斷的，不是模型給的。換成真實模型後，模型可能把不符合興趣的任務排在前面，卡片標示與順序不一定一致，這是預期的行為。

## 限制

- 任務的「標籤」就是所屬品牌的類別，沒有另外的任務標籤。
- 「首次使用的會員可選擇興趣」目前在活動、U 問卷的「為你推薦」區塊與「個人」，沒有額外的引導畫面，首頁也不顯示推薦。
- 只有一位示範會員；興趣不會依瀏覽或參與紀錄自動調整。
- 模擬 AI 只做「符合興趣的排前面」，不代表真實模型的推薦品質。
