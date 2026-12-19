# MVP 02 實作結果（R2）

`LCWUHSIEN/UUPON.App` · `issue-2-survey-points` · 基準 `849817a946f0951050014f048f7a2325484aade0`。開工前與交付前均核對遠端 `main`。Issue #2 由簡宇宏（GitHub `RodHong`）認領，並已留言占用 migration 003。開工及交付核對時，遠端分支未包含 migration 003 或 ADR 0003，沒有開啟中的 PR。 [Issue #2](https://github.com/LCWUHSIEN/UUPON.App/issues/2) · [占用留言](https://github.com/LCWUHSIEN/UUPON.App/issues/2#issuecomment-7860535173) · [基準 commit](https://github.com/LCWUHSIEN/UUPON.App/commit/849817a946f0951050014f048f7a2325484aade0)

## R2 審查修整

- 一般管理端驗證 API 的 SQL 欄位投影移除 `responseId`。新增測試檢查成功及拒絕紀錄的 JSON，確認回覆 ID、原文與底層欄位名稱未傳出，並直接查 SQLite 確認成功驗證仍有回覆外鍵、拒絕仍無回覆關聯。驗證和發點仍可用驗證編號核對。
- 既有麥穗活動改問試吃意願，雲豆咖啡沿用試喝意願。已修正不相容的測試題目，保留原有斷言涵蓋範圍。兩個 seed 活動均有對應的提交測試。
- 分表與 API 欄位投影只涵蓋模擬資料層的保護，內部關聯仍可追溯。#9 的獨立來源投影採回覆 ID、題目及回答，排除會員、驗證編號與精確時間。正式匿名化須另行評估。
- R2 保留核准的 migration 003、點數台帳、交易及一次領取。既有資料庫中的已發布題目及回覆快照維持原始內容，新示範資料才使用修正後題目。

## 驗收對照

| Issue #2 驗收條件 | 實作與驗證 |
| --- | --- |
| 從已發布活動進入任務中心，可查看資格、完成條件、獎勵及進度並提交。 | 首頁活動卡可前往任務中心，再開啟品牌問卷。雲豆咖啡草稿經送審、核准並發布後，E2E 驗證上述欄位、空白回覆提示和成功提交。 |
| 通過驗證後更新會員餘額及取得紀錄，點鑽管理端可查驗證與發點。 | 一次提交產生有效回覆、通過驗證與正數台帳異動。E2E 驗證 0 點變成 50 點、重新整理後仍為已完成、取得紀錄與管理端一致，管理端可辨認同活動一次拒絕及一次發點。 |
| 未通過、重複領取、名額不足及預算不足時不發點，問卷只用模擬或去識別化資料。 | API 整合測試覆蓋空白、漏答、非法輸入、重送、有效期間之外、缺日期、下架、指定消費模板、名額、預算、展示時間回撥、回滾與升級。問卷回覆只存伺服器白名單對應的模擬文字。每次業務拒絕留下原因，餘額與有效問卷數不變。 |

## Migration、點數交易與文件

- [Migration 003](../../../src/server/migrations/003_task_verifications_and_points.sql) 新增 `members`、`survey_responses`、`task_verifications`、`point_transactions`，保留 001、002。升級現有 v2 時建立固定展示會員，保留原始活動、模板、紀錄與展示時間。Seed 可重建原有麥穗烘焙情境，另外提供可送審的雲豆咖啡新品問卷草稿。
- 有效回覆只保存回覆 ID、活動、題目快照、模擬回答與實際時間。會員與回覆之間的關聯保存在驗證紀錄，資料表外鍵可供原始流程稽核。#9 的資料來源可直接按活動查有效回覆，無需和會員識別資料連接。
- `task-grant` 部分唯一索引保障每會員每活動最多一筆發點，`source_kind + source_id` 保護異動來源不重複。發點交易取得 SQLite 寫入鎖後重查資格、領取、名額與預算。成功才寫回覆、驗證及發點三筆相關資料。寫入失敗整筆回滾，業務拒絕只提交驗證紀錄。
- [ADR 0003](../../../docs/adr/0003-point-ledger-and-task-grants.md) 說明台帳餘額、交易一致性及共用方式。[詞彙表](../../../GLOSSARY.md) 記錄任務驗證、發點、台帳、餘額及點數取得紀錄。[#3 與 #11 技術交接](../../../docs/mvp02-points-handoff.md) 提供共用函式、交易界線、來源與去重契約。

## API 契約

展示用會員由伺服器使用固定 `demo-member`。JSON 提交只接受答案，會員身份、獎勵及活動使用的配額由伺服器決定。

| API | 成功回應與錯誤 |
| --- | --- |
| `GET /api/member/home` | 200，沿用原有 `displayTime`、`campaigns` 與類別篩選，增加 `balance`。 |
| `GET /api/member/tasks/:id` | 200，`name`、`copy`、`startDate`、`endDate`、`reward`、`requirement`、`questions`（`index`、`text`、允許的 `{ value, label }` 選項）、`eligibility`、`progress`。有效期間外、未發布、缺日期或沒有品牌問卷的活動回 404。 |
| `POST /api/member/tasks/:id/survey` | 請求範例 `{"answers":[{"questionIndex":0,"optionId":"interested"}]}`。201 回 `{ progress: "completed", balance, transaction }`。未知活動回 404，JSON 或答案不合法回 422，其餘已知業務拒絕回 409。持久化失敗回 500 並回滾。 |
| `GET /api/member/points` | 200，`{ balance, transactions }`。每筆異動含 `id`、`campaignId`、`campaignName`、`sourceKind`、`sourceId`、`delta` 與 `at`。 |
| `GET /api/admin/campaigns/:id/task-records` | 200，`{ verifications, grants }`，包含結果與原因、模擬會員、發點額、時間及交叉識別編號。驗證與發點可依驗證編號核對。API 排除回覆 ID、原文及其關聯欄位。未知活動回 404。 |

業務錯誤使用原有 `{ error, violations }` 介面，在 `violations[].code` 回傳穩定的原因碼。任務資格為 `eligible`、`inactive`、`unsupported-task`、`invalid-task`、`already-claimed`、`quota-exhausted` 或 `budget-insufficient`。答案不符另用 `invalid-answers`。進度為 `not-started` 或 `completed`。已知活動且可解析 JSON 的拒絕會寫入驗證原因，JSON 語法錯誤與查無活動的請求不寫入該活動的驗證紀錄。

## 基準與本次測試

開發前基準為 80 項 Vitest、2 項隔離 Chromium E2E，另有型別檢查通過。R1 通過 117 項 Vitest 與 3 項隔離 E2E。R2 先加回覆識別與兩項 seed 情境測試，修整前兩項預期失敗，分別為管理端 JSON 洩出回覆 ID 以及麥穗題目不相容。 [前置盤點](MVP02-PREFLIGHT.md)

| R2 指令或驗證 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過，exit 0。 |
| `npm test` | 5 個測試檔，120 項通過。保留 R1 的 117 項，新增 3 項 API 測試。 |
| `npx --no-install playwright install chromium --only-shell` | 安裝至獨立的 `PLAYWRIGHT_BROWSERS_PATH`，下載端點回傳 HTTP 403 `Domain forbidden`，exit 1。 |
| `npm run e2e` | exit 1。Cloud 缺少 Playwright 1.63.0 Chromium Headless Shell v1243，3 項均在啟動瀏覽器時失敗，未執行頁面斷言。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離拷貝用系統 Chromium 156.0.8078.79，3 項全數通過，12.2 秒。 |
| `npm run build` | 通過，產物在隔離拷貝。 |

測試環境為 Node.js v24.22.3、npm 11.19.1。系統 Chromium、另建的測試設定與 SQLite 檔案都用於隔離測試。驗收截圖涵蓋 [任務完成](1-task-completed.png)、[會員點數取得紀錄](2-member-points.png)及[點鑽管理端紀錄](3-admin-records.png)。 [PR 測試紀錄](https://github.com/LCWUHSIEN/UUPON.App/pull/13)

## 變更檔案

| 範圍 | 檔案 |
| --- | --- |
| 共用規則與契約 | `src/shared/templates.ts`、`campaign.ts`、`lifecycle.ts`、`schemas.ts`、`task-verification.ts`、`points.ts` |
| SQLite、Seed 與 Hono | `src/server/migrations/003_task_verifications_and_points.sql`、`db.ts`、`seed.ts`、`app.ts`、`tasks.ts`、`points.ts` |
| 會員端 | `src/web/App.tsx`、`member/CampaignCard.tsx`、`member/TaskCenter.tsx`、`member/MemberHome.tsx`、`member/TaskDetail.tsx`、`member/PointsPage.tsx` |
| 點鑽管理端與 UI | `src/web/admin/CampaignEditor.tsx`、`admin/TaskRecords.tsx`、`ui/index.tsx` |
| 測試與證據 | `src/shared/campaign.test.ts`、`src/shared/task-verification.test.ts`、`src/server/app.test.ts`、`e2e/publish-campaign.spec.ts`、`e2e/survey-points.spec.ts`、`docs/evidence/mvp-02/` 三張截圖 |
| 文件 | `docs/evidence/mvp-02/MVP02-RESULTS.md`、`GLOSSARY.md`、`docs/adr/0003-point-ledger-and-task-grants.md`、`docs/mvp02-points-handoff.md` |

## 已知限制與交付狀態

- 展示採固定單一模擬會員與三個固定選項「我會想試試看」、「我想再了解」、「目前沒有興趣」。這三項只適用於試用意願類題目，無法表達品項、時段或自由文字回覆。會員端沒有登入或角色權限系統，測試可由伺服器注入第二位模擬會員。既有活動已發布後，資格以活動期間、模板、領取狀態、名額與預算判定。
- #1 的審核會先限制 `獎勵 × 名額 ≤ 預算`。預算單獨不足使用合成中間狀態驗證，正常的固定獎勵活動多由名額先達上限。
- 本次的會員頁驗收為餘額及取得紀錄。台帳契約已支援負點數，兌券、指定消費與問卷摘要的完整流程由各議題接續。
- 本地分支及交付檔案送交 GPT 驗收，GitHub Issue #2 仍開啟。完整差異以最新 `main` 為基準，涵蓋本次實作、文件、測試與截圖。已審核的前置盤點文件保存在同一目錄。 [完整差異](https://github.com/LCWUHSIEN/UUPON.App/pull/13/files) · [PR 說明](https://github.com/LCWUHSIEN/UUPON.App/pull/13) · [接續開發交接](../../mvp02-points-handoff.md)
