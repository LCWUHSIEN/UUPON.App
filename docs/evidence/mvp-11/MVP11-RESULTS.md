# MVP 11 指定消費任務驗證與發點

## 整合基準

- 遠端 `main` 為 `62d84e4b0cb6aa20aa95f508c1d49ed5199be429`，已包含 PR #14 至 #18。本地 `issue-11-purchase-points` 以合併方式保留 WIP commit `51bcddeb78b26fba09fba7e351b48df43411f4f7`。
- 保留最新版 `createApp(db, memberId, options)`、兌券、關鍵字搜尋、模擬 AI 搜尋及其測試。在正式加入 005 前確認 `main` 最大 migration 編號為 004，005 由 Issue #11 使用。005 沿用已審查的 SQL 結構，更新檔首註解。 [Issue #11](https://github.com/LCWUHSIEN/UUPON.App/issues/11) · [Migration 005 登記](https://github.com/LCWUHSIEN/UUPON.App/issues/11#issuecomment-7867489903) · [PR #14](https://github.com/LCWUHSIEN/UUPON.App/pull/14)

## 資料庫驗收

依 ADR 0005，以 `schema_migrations` 記錄檔名。新增 `005_pos_transactions.sql`，SQL 沿用已審查的資料表、約束與索引。Migration 001–004 與原有執行器均保留。

| 情境 | 驗證結果 |
| --- | --- |
| 全新資料庫 | Migration 001–005 依序完成，記錄 5 個檔名，`user_version` 為 5。 |
| 舊版 `user_version=4` 或已有四筆 `schema_migrations` | 先在 004 資料庫實際完成問卷與兌券，再原地升級。會員、問卷、驗證、點數台帳、兌換、票券與適用門市均逐列比對保留。升級後餘額為 10 點，票券仍可讀取。 |
| 重複啟動與外鍵 | 重跑 migration 及重開實體測試庫都保留原遷移紀錄。新建、升級、重建 seed 與雙連線驗證之後，`foreign_key_check` 皆無錯誤。 |
| POS 欄位與約束 | 覆蓋交易編號、會員及品牌門市外鍵、正整數金額、日期時間格式及交易狀態。 |
| 展示資料 | 正式 migration 建表，seed 建立待發布活動與 6 筆 POS 交易。連續重建可清除領點、兌換與票券，並保留完整的商城與 POS 展示資料。 |

[Migration 005](../../../src/server/migrations/005_pos_transactions.sql) · [ADR 0005](../../adr/0005-migration-runner-tracks-filenames.md)

## 跨議題流程

使用正式 migration 與 seed 的 Playwright 測試，從 0 點完成問卷取得 50 點，兌換 40 點咖啡券後剩 10 點，再驗證 NT$180 模擬 POS 交易取得 30 點，最終餘額為 40 點。台帳只有問卷、兌換與指定消費三筆異動，咖啡券仍可查閱。重送同一筆交易回 409，管理端發點 ID 與會員台帳一致。另有跨活動防重、名額與預算、失敗後再用、台帳寫入失敗回滾的 API 測試。

[門檻不足](1-pos-rejected.png) · [指定消費發點](2-pos-granted.png) · [點數台帳](3-member-points.png) · [票券](4-ticket-detail.png) · [管理端](5-admin-records.png)

## 測試紀錄

| 指令 | 基準／候選結果 |
| --- | --- |
| `npm run typecheck` | 候選通過。 |
| `npm run build` | 候選通過。 |
| `npm test` | 基準 185 項，候選 231 項全數通過。 |
| `npm run e2e` | 候選 exit 1。12 項均在瀏覽器啟動時中止，因缺少 Playwright Chromium Headless Shell v1243。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離系統 Chromium，基準 11 項及候選 12 項全數通過。 |
| `node --import tsx mvp11-tools/verify-contention.mjs` | 正式 005 下，跨活動競爭同交易及兩會員競爭最後名額各出現一筆 201、一筆 409，每組只發 30 點一次。 |

環境為 Debian Linux、Node.js v24.22.3、npm 11.19.1、系統 Chromium 156.0.8078.79。隔離 Playwright 設定、原始錯誤輸出、完整測試輸出與可重現的雙連線腳本收錄於交付包。Git 儲存庫使用原有 Playwright 設定。

模擬 POS 仍使用虛構資料。正式 POS、真實會員識別及退款後點數沖回須另行設計。已有資料的展示環境須明確執行重設式 seed 才會取得新展示活動，只需保留既有資料時直接啟動伺服器完成升級。 [技術交接](../../mvp11-purchase-handoff.md)
