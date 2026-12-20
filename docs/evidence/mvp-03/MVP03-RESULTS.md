# MVP 03 實作結果（R2）｜用點數兌券

儲存庫 `LCWUHSIEN/UUPON.App`，本地 `issue-3-redemption`，基準 `082ab2e85da2414029296e008d491d8bcc66549b`。PR #13 已合併，#2 已正式關閉，RodHong 已認領 #3 並留存 Migration 004 占用紀錄。 [Issue #3](https://github.com/LCWUHSIEN/UUPON.App/issues/3) · [占用留言](https://github.com/LCWUHSIEN/UUPON.App/issues/3#issuecomment-7861349594) · [已審查前置盤點](MVP03-PREFLIGHT.md)

## R2 審查修整

會員票券列表與詳情 API 增列 `itemId`，直接取自既有 `redemptions.item_id`。新增兩個整合測試，分別驗證同品牌、同名的不同優惠仍各自對到正確兌換項目，以及商城更名、停售或調整門市後仍保留原項目 ID、名稱與門市快照。會員票券詳情及點鑽管理端兌換紀錄顯示完整票券編號，既有兌券 E2E 加強為核對兩個畫面上的同一個 ID。 [票券詳情](2-ticket-detail.png) · [管理端紀錄](4-admin-redemptions.png)

開工及交付時重新核對遠端 `main`，均為 `082ab2e85da2414029296e008d491d8bcc66549b`。未見其他 PR 占用 Migration 004，本地 004 與已審查 R1 逐位元組相同。點數規則、原子交易與票券資料結構沿用 R1。票券快照與兌換冪等已依維護者意見採用為 ADR 0004。 [ADR 0004](../../adr/0004-ticket-snapshots-and-redemption-idempotency.md)

## 驗收對照

| 驗收要求 | 完成及驗證 |
| --- | --- |
| 首頁精選、商城顯示商品及優惠券點數、能確認兌換 | 40 點雲豆咖啡燕麥拿鐵兌換券列在首頁精選，商城也列出 60 點雲豆咖啡季節單品豆。確認頁顯示價格、餘額、票券有效日及品牌門市。兩類兌換皆交付未使用票券。 |
| 成功時同時扣點、建立票券及兌換紀錄，並提供品牌門市導流 | E2E 先通過 #2 問卷取得 50 點，再兌換咖啡券。餘額為 10 點，會員可見扣除 40 點、未使用票券與效期；票券及商城都可前往品牌與適用門市。點鑽管理端以既有佈局提供唯讀紀錄。 [票券詳情](2-ticket-detail.png) · [點數紀錄](3-points-record.png) · [管理端紀錄](4-admin-redemptions.png) |
| 點數不足時提示兌換未成立，餘額和票券維持原狀 | E2E 驗證 0 點時顯示不足與原餘額。API 測試確認台帳、兌換紀錄及票券維持原樣。 [點數不足](1-insufficient-points.png) |
| 修正價格、重送及競爭 | 價格不同回 409 並重讀報價。成功後回應遺失的 E2E 測試重新整理、重送原請求，取得原票券且只扣一次。使用兩條獨立 SQLite 連線競爭同一會員的 50 點，結果為一次 201、一次 409、餘額 10 點。 |

## 資料與 API

[Migration 004](../../../src/server/migrations/004_redemptions_and_tickets.sql) 新增 `redemption_items`、`redemption_item_stores`、`redemptions`、`tickets` 與 `ticket_stores`。升級已具備固定展示產品與門市的 v3 資料庫時，也會建立對應商城項目，原有會員點數與產品可直接用於兌換。新庫由 seed 建立展示項目。信義店和大安店適用咖啡券，信義店適用季節單品豆。兩種票券效期皆為 2027-01-31（含當日）。

兌換於 SQLite 立即交易內重讀項目、適用門市、有效日、餘額與伺服器價格。使用 `appendPointTransaction` 寫負數異動，接著寫兌換紀錄、票券與門市快照，任一寫入失敗一起回滾。以 `member_id + request_id` 保障同一已成功確認不重複扣點。紀錄時間由 `wallClock()` 供應，資格與票券失效由展示日期判定。

| API | 行為 |
| --- | --- |
| `GET /api/member/home` | 保留原欄位，增列 `featuredRedemptionItems`。 |
| `GET /api/member/redemption-items`、`GET /api/member/redemption-items/:id` | 商城列表與確認所需的單項資料、品牌、門市。單項另回目前點數餘額。 |
| `POST /api/member/redemptions` | 收 `itemId`、`requestId`、`expectedPoints`。新成功回 201，重送成功回 200 及同一組 ID。業務拒絕回 409 與穩定原因碼，資料格式不符回 422。SQLite 鎖等候逾時回可重試的 503。 |
| `GET /api/member/tickets`、`GET /api/member/tickets/:id` | 本會員票券及詳情。回傳票券 `id`、原兌換 `itemId`、票券狀態、發券品牌及門市快照。跨會員詳情回 404。 |
| `GET /api/member/points` | 沿用現有台帳與餘額，兌換異動可附 `sourceLabel` 顯示品項名稱。 |
| `GET /api/admin/redemptions` | 既有模擬點鑽管理端的唯讀記錄，顯示時間、模擬會員、品牌、品項、扣點、票券狀態與票券編號。 |

[技術交接與維護限制](../../mvp03-redemption-handoff.md) 包含 #4 的票券狀態及門市快照、#5 的查詢來源、冪等與台帳契約。正式核銷與搜尋由後續議題交付。

## 前置盤點基準

原基準版本完成 Typecheck、Build、120 項 Vitest 及隔離 Chromium 的 3 項 E2E。基準證據完整保存在交付包的 `preflight-evidence/`，含原始下載限制、E2E 記錄及 50 點台帳唯讀查核。

## R1 驗證

| 指令 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過。 |
| `npm run build` | 通過。 |
| `npm test` | 139 項通過，保留 120 項既有測試，新增 19 項共用規則、API 與 migration 驗證。 |
| `npm run e2e` | Exit 1。預設 Chromium Headless Shell v1243 執行檔缺失，瀏覽器未啟動。保留原始輸出。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離 Chromium 5 項全數通過（19.2 秒），涵蓋 3 項既有回歸、完整兌券主線及失聯重試。 |
| 兩個獨立 SQLite 連線 | 同會員不同請求競爭同一筆 50 點餘額時，結果為一筆扣點、一筆兌換、一張票及兩個門市快照，餘額 10 點。 |

TDD 先確認共用模組尚未存在、新 API 回 404 及 v3 示範庫缺商品等失敗，再實作。整合測試亦驗證精確餘額、費用改變、跨會員查閱、期限邊界、門市快照、重新 seed 與建票故障回滾。Migration 003 的 v2 升級測試維持原資料保留斷言，現今完整 migration 後的 `user_version` 更新為 4。完整輸出、隔離設定及連線競爭腳本位於交付包 `test-logs/`。

## R2 驗證

| 指令 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過。 |
| `npm run build` | 通過。 |
| `npm test` | 6 個測試檔，141 項通過。保留 R1 的 139 項並新增 2 項 API 關聯測試。 |
| `npm run e2e` | Exit 1。Cloud 未安裝 Chromium Headless Shell v1243，5 個案例在瀏覽器啟動階段中止。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離系統 Chromium 156.0.8078.79，5 項全數通過（17.2 秒）。 |
| 兩條獨立 SQLite 連線 | 重新驗證一筆 201、一筆 409、一張票、兩門市快照及 10 點餘額。 |

兩項關聯測試在實作前均因 API 尚未提供 `itemId` 而失敗。安裝限制、原始指令錯誤及隔離執行紀錄分別收在交付包 `test-logs/`。

## PR #14 文件修整驗證

本次差異為 ADR 正式採用、技術交接及驗收報告更新。逐檔比對確認應用程式、點數規則、測試程式、測試設定、驗收截圖與 Migration 004 皆沿用已審查的 R2 版本。

| 重新執行指令 | 結果 |
| --- | --- |
| `npm run typecheck`、`npm run build` | 通過。 |
| `npm test` | 6 個測試檔、141 項通過。 |
| `npm run e2e` | Exit 1。Cloud 缺少 Chromium Headless Shell v1243，5 項在瀏覽器啟動階段中止。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 隔離系統 Chromium 156.0.8078.79，5 項全數通過（17.2 秒）。 |

本次原始指令與隔離執行輸出收在交付包的 `test-logs/`。

## 審查注意事項

全部是模擬資料，待確認的兌換請求可在同一分頁重新整理後重試。點鑽管理端沿用原有展示模式，正式權限隔離留待產品串接。發券快照與成功請求冪等鍵已定案為 ADR 0004。後續 ADR 自 0005 起依團隊規範協調。Migration 004 內既有展示資料保留，後續以 seed 或測試資料建立展示資料。停用品項採停售，保留歷史票券與兌換紀錄的追溯。候選版本由 PR #14 交付最終審查。 [PR #14](https://github.com/LCWUHSIEN/UUPON.App/pull/14)
