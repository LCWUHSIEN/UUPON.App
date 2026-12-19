# MVP 11 指定消費任務驗證與發點（候選 WIP）

## 基準與進度

儲存庫為 `LCWUHSIEN/UUPON.App`，本地分支 `issue-11-purchase-points` 以遠端 `main` 的 `082ab2e85da2414029296e008d491d8bcc66549b` 為基準。Issue #11 由 RodHong 負責，前置 Issue #2 已關閉。PR #14 仍開啟，遠端 main 的 migration 序列只有 001–003。已在 Issue #11 登記經維護者核准的 005 與合併順序。 [Issue #11](https://github.com/LCWUHSIEN/UUPON.App/issues/11) · [Migration 005 登記](https://github.com/LCWUHSIEN/UUPON.App/issues/11#issuecomment-7867489903) · [PR #14](https://github.com/LCWUHSIEN/UUPON.App/pull/14)

005 草稿在交付包 `migration-draft/005_pos_transactions.sql`。草稿尚未放入正式 migration 目錄或執行。既有 runner、Migration 001–003 和 #2 點數規則維持原樣。候選程式在只有 001–003 的資料庫可執行既有功能。指定消費候選 API 和畫面驗證使用獨立 POS fixture。

## 驗收對照

| 項目 | 驗證結果 |
| --- | --- |
| 合格且未使用交易發點、會員查閱餘額及取得紀錄 | NT$180 成功取得 30 點，隔離 Chromium 查到點數紀錄及重新載入後的已使用狀態。共用規則與 API 分別驗證 NT$150 及剛好達門檻時可成功發點。 |
| 不合格交易不發點 | 覆蓋金額不足、品牌與門市不符、交易不存在或不屬目前會員、交易早於活動或晚於展示時間、活動結束、取消及退款。 |
| 重複驗證、名額及預算 | 同會員同活動防重、同交易跨活動防重、失敗後可在其他符合活動重用。獨立連線分別競爭同交易與最後名額，均只有一筆發點。 |
| 原子回滾與驗證紀錄 | 強制台帳寫入錯誤後，驗證與點數均未寫入，同一筆交易可重試。預期的業務拒絕保存拒絕原因。管理端可查閱拒絕原因、成功驗證及發點。 |
| 正式 migration 升級及 #3 回歸 | 待 004 合併後執行。現有候選的 148 項 Vitest 包含基準 120 項及候選新增 28 項。隔離 Chromium 已驗證 #1、#2 基準的 3 項 E2E。 |

## 測試結果

環境為 Debian Linux、Node.js v24.22.3、npm 11.19.1。隔離瀏覽器為系統 Chromium 156.0.8078.79。正式 Playwright 設定未變更。

| 指令或驗證 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過。 |
| `npm run build` | 通過。 |
| `npm test` | 6 個測試檔、148 項全數通過。 |
| `npm run e2e` | Exit 1，三項均在啟動瀏覽器時中止。原始輸出顯示找不到 Playwright Chromium Headless Shell v1243。本次沒有執行瀏覽器下載。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離 Chromium，3 項既有 E2E 通過。 |
| `npm run e2e -- --config pos-playwright.config.ts` | 隔離 Chromium，1 項額外 POS fixture E2E 通過。涵蓋發布、拒絕、成功發點、會員餘額與管理端紀錄。 |
| `node --import tsx mvp11-tools/verify-contention.mjs` | 2 組獨立連線競爭均通過。每組 201 和 409 各一次，台帳各只寫入一筆 30 點。 |

交付包的 `test-logs/` 保存輸出與指令狀態，`test-tools/` 保存隔離環境及可重現程式，`evidence/` 保存四張 POS fixture 操作截圖。審查過的前置盤點及當時基準證據在 `preflight/`。

## 004 合併後的驗收

安全同步最新 main，重查 004 與 005 是否連續，再正式加入 005。驗證空庫完整初始化、已套用 004 的資料庫升級至 005 後仍保有會員、問卷、點數、兌換與票券資料，以及正式資料表約束。接著用正式 migration 與示範 seed 重跑 POS E2E、雙連線競爭、Typecheck、Build、Vitest 及最新 main 的全套 E2E，包括 #3。建議將本交付包的 POS fixture E2E 轉為以正式 migration／seed 啟動的 `e2e` 規格。

正式 POS 串接、真實會員識別及已發點後的退款沖回留待後續設計。本次沿用 ADR 0003，並記錄一筆消費跨活動最多成功領點一次的產品決策。 [技術交接](../../mvp11-purchase-handoff.md)
