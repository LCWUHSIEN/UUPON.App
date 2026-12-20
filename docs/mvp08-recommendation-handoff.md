# MVP 08 任務推薦交接

適用於 #12 交付證據，以及之後換成真實模型。設計原則依 [ADR 0006](adr/0006-ai-providers-behind-interfaces-with-mock-first.md)：AI 透過介面接入，首版用**模擬 AI**，並保留失敗退路。

## 運作方式

1. 會員在任務中心「為你推薦」勾選**興趣**（品牌類別），存在 migration 006 的 `member_interests`。
2. 伺服器先依平台規則找出**可參與的任務**：會員端看得到、模板支援（品牌問卷、指定消費），且 `taskGrantEligibility` 判定可領點（沒領過、名額與預算還夠）。原始順序依活動開始日、再依活動編號，不受活動更新時間影響。
3. 候選任務交給 AI（`src/server/ai/task-ranking.ts` 的 `TaskRankingProvider`）排序。輸出用 `taskRankingSchema` 與 `orderByRanking`（`src/shared/recommendation.ts`）檢查：只能包含候選任務、不能重複；AI 漏掉的依原順序補在後面。
4. 回傳的每個任務附上資格、條件簡述、獎勵與「是否符合興趣」，點「查看任務」進入 #2 的任務頁看完整條件。

## 模擬 AI（規則對照）

`ruleBasedTaskRanking`：類別符合興趣的任務排前面，其餘維持原順序，沒有呼叫真實模型。畫面標明「目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效」。

## 推薦失敗

管理端「模擬 AI 失敗」開關（與 #6 共用）打開時，或 AI 拋出錯誤、輸出格式不符、排出候選以外的任務時，`GET /api/member/recommendations` 回 503（`ai-unavailable`）。畫面提示「推薦暫時無法提供，以下為一般任務清單」，**一般任務清單**與任務中心置頂照常顯示。

## API

| API | 用途 |
| --- | --- |
| `GET /api/member/interests` | 類別清單與會員已選的興趣 |
| `PUT /api/member/interests` | `{ "categoryIds": ["coffee"] }`，不存在的類別回 422 |
| `GET /api/member/recommendations` | `{ ai, interests, tasks }`；失敗時 503 |

## 換成真實模型

新增一個實作 `TaskRankingProvider` 的模組，經由 `createApp` 的 `taskRanking` 選項接入。可參與與否仍由規則決定，模型只能排序；規則、畫面與資料庫都不用改。

## 限制

- 任務的「標籤」就是所屬品牌的類別，沒有另外的任務標籤。
- 只有一位示範會員；興趣不會依瀏覽或參與紀錄自動調整。
- 模擬 AI 只做「符合興趣的排前面」，不代表真實模型的推薦品質。
