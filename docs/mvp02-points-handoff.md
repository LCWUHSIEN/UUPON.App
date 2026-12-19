# MVP 02 點數台帳技術交接

適用於 #3 兌券扣點與 #11 指定消費發點。以 migration 003 的資料表及查詢規格為準。 [ADR 0003](adr/0003-point-ledger-and-task-grants.md) · [前置盤點](evidence/mvp-02/MVP02-PREFLIGHT.md) · [驗收報告](evidence/mvp-02/MVP02-RESULTS.md)

## 共用介面

| 介面 | 用法 |
| --- | --- |
| `pointBalance(db, memberId)` | 以 `SUM(delta)` 取得餘額，無紀錄時為 0。會影響寫入的餘額判斷須在呼叫端原子交易內重新讀取。 |
| `memberPoints(db, memberId)` | 從同一 SQLite 讀取快照取得餘額與異動歷程。回傳每筆的帶符號點數、來源、時間及可選活動。 |
| `appendPointTransaction(db, entry)` | 寫入一筆異動並回傳異動 ID。呼叫端提供 `memberId`、`campaignId`（可為 null）、`sourceKind`、`sourceId`、`delta`、`at` 及可選的 `verificationId`。呼叫端管理整筆交易。 |
| `grantUsage(db, memberId, campaignId)` | 從該活動的 `task-grant` 台帳取得會員是否已領取、成功發點筆數及點數總額。 |
| `taskGrantEligibility(campaign, today, usage)` | 依指定展示日期、活動狀態、模板設定、單次領取、名額與預算，回傳 `eligible` 或拒絕原因。各任務另需驗證自己的證據。 |

[SQLite 實作](../src/server/points.ts) · [發點規則](../src/shared/task-verification.ts) · [台帳契約](../src/shared/points.ts) · [Migration 003](../src/server/migrations/003_task_verifications_and_points.sql)

## #3 兌券

1. 在 `db.transaction(...).immediate()` 內解析會員及兌換項目、重新取得所需點數及 `pointBalance`，並檢查餘額是否足夠。
2. 成功時同一交易寫兌換紀錄、未使用票券與 `appendPointTransaction`。建議 `sourceKind: "redemption"`、`sourceId` 為可追溯的兌換紀錄 ID、`delta` 為負整數。沒有活動關聯時傳 `campaignId: null`。
3. 點數不足或後續寫入失敗時，維持既有餘額與票券狀態。資料庫會拒絕相同 `sourceKind + sourceId` 再次寫入。請求重送如何對回同一次兌換，須依 #3 的兌換契約決定。
4. `GET /api/member/points` 已傳回所有符號的異動。#2 的會員頁展示正數的點數取得紀錄，扣除紀錄 UI 可在 #3 接續。 [#3](https://github.com/LCWUHSIEN/UUPON.App/issues/3)

## #11 指定消費

1. 由 `templates.ts` 的 `purchase` 模板接上指定消費的證據驗證。在 SQLite 立即交易內使用 `getDisplayTime()` 的日期、`grantUsage` 與 `taskGrantEligibility` 重查共用資格，並查核交易證據是否已使用。
2. 同一交易保存成功驗證及發點，台帳使用 `TASK_GRANT_SOURCE`（`task-grant`）讓部分唯一索引與活動彙總涵蓋指定消費。使用可追溯的來源 ID，避免與 #2 的 `verification:<id>` 重疊，並將驗證 ID 寫到 `verificationId`。
3. 指定消費的驗證紀錄可保留 `response_id` 為 null。模擬交易本身是否可跨活動使用及如何對證據去重，依 #11 驗收確定範圍。若要新增資料庫約束，使用後續協調的 migration。
4. 管理端按活動的發點查詢已涵蓋全部 `task-grant` 異動。#11 可補上指定消費特有的驗證原因與畫面文字。 [#11](https://github.com/LCWUHSIEN/UUPON.App/issues/11)

## #9 問卷摘要與原文回查

1. 依 `campaign_id` 從 `survey_responses` 讀取 `id, questions, answers`，範圍限於該活動已成功發點的有效回覆。題目與答案是依順序對應的 JSON 陣列。回查原文時同時比對活動 ID 與回覆 ID。
2. 摘要及原文介面採獨立欄位投影，保留回查所需的回覆 ID、題目及模擬答案，排除會員、驗證編號及精確時間。一般管理端驗證 API 持續提供驗證與發點的交叉識別，排除回覆 ID 與原文。資料庫內部的 `task_verifications.response_id` 留供內部稽核。
3. 分表與欄位隔離用來降低回覆和模擬身分被直接對照的機會。資料庫的內部關聯仍存在，正式匿名化應另行評估。固定答案只有「我會想試試看」、「我想再了解」及「目前沒有興趣」，適用於試用意願類題目，只能用於展示摘要及原文回查流程。 [#9](https://github.com/LCWUHSIEN/UUPON.App/issues/9)
