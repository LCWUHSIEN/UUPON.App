# MVP 03 開發前置盤點｜用點數兌券

盤點日期 2026-12-19（UTC）。本文件為設計與測試規劃，供 GPT 審查及簡宇宏確認。

## 基準、認領與開工條件

| 項目 | 查核結果 |
| --- | --- |
| 儲存庫與最新遠端 main | `LCWUHSIEN/UUPON.App`，`082ab2e85da2414029296e008d491d8bcc66549b`，提交主旨 `[MVP 02] 完成品牌問卷並累點 (#13)`。 |
| PR #13 | GitHub 顯示已合併至 `main`，合併 commit 就是上述基準。另比對最終 PR 分支 `9d6b0d05c800257055c960fd43402b2dce14b2be` 的程式、ADR 與交接文件。 |
| 前置依賴 | GitHub 原生 Blocked by API 列出唯一依賴 #2，狀態為 Closed／Completed。 |
| Issue #3 | Open，已指派給 `RodHong`。維護者 LCWUHSIEN 已留言確認解鎖，要求沿用點數台帳及單一 SQLite 立即交易。 |
| Migration 004 | RodHong 已在 #3 留言占用。基準樹中只有 001–003，當時沒有開啟中的 PR 可見有衝突。實作起始與送審前再核對 `main`，如有撞號先協調。 |
| 開發分支 | 確認原工作樹乾淨，抓取最新 `origin/main` 後建立本地 `issue-3-redemption`。目前分支仍指向上述基準、工作樹乾淨。 |

[PR #13](https://github.com/LCWUHSIEN/UUPON.App/pull/13) · [Issue #2](https://github.com/LCWUHSIEN/UUPON.App/issues/2) · [Issue #3](https://github.com/LCWUHSIEN/UUPON.App/issues/3) · [維護者開工留言](https://github.com/LCWUHSIEN/UUPON.App/issues/3#issuecomment-7861314231) · [Migration 004 占用留言](https://github.com/LCWUHSIEN/UUPON.App/issues/3#issuecomment-7861349594)

已閱讀基準版的 AGENTS.md、CONTRIBUTING.md、GLOSSARY.md、架構說明、ADR 0003 與 #3 技術交接。Issue #3 原文連到舊 `restart` 路徑，規格以基準樹內版本為準。 [AGENTS.md](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/AGENTS.md) · [CONTRIBUTING.md](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/CONTRIBUTING.md) · [GLOSSARY.md](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/GLOSSARY.md) · [架構說明](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/docs/architecture.md) · [MVP 規格](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/docs/mvp-spec.md) · [ADR 0003](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/docs/adr/0003-point-ledger-and-task-grants.md) · [#3 兌券技術交接](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/docs/mvp02-points-handoff.md#3-兌券)

## 正式驗收條件

1. 首頁可查看精選兌換項目，商城可查看商品與優惠券及其所需點數，會員可確認兌換。
2. 成功兌券會同步扣點、建立未使用票券及留存兌換紀錄。會員可從商城或票券前往品牌及門市頁。
3. 點數不足時提示兌換未成立，餘額與票券狀態維持原樣。

對應 MVP 規格的點數取得／扣除紀錄、商城確認、票券查閱及品牌門市動線。#3 預計提供「我的票券」及未使用票券查閱。後續 #4 會核銷及寫入已使用狀態，#5 會將點數、適用門市與持有票券用於折抵搜尋。 [Issue #3](https://github.com/LCWUHSIEN/UUPON.App/issues/3) · [Issue #4](https://github.com/LCWUHSIEN/UUPON.App/issues/4) · [Issue #5](https://github.com/LCWUHSIEN/UUPON.App/issues/5)

## 既有功能與可共用資產

| 層級 | 現有內容與 #3 用途 |
| --- | --- |
| 目錄 | `brands`、`categories`、`products`、`stores` 已有完整主鍵與品牌關聯。產品主檔可共用名稱、描述、品牌，門市已有店址、座標、營業時間及品牌 ID。點鑽管理端已有品牌、產品、門市維護。 |
| 活動 | `campaigns`、`campaign_stores`、`campaign_log` 支援 #1、#2 主線。商城需自己維護可兌換項目的適用門市，可能與問卷活動門市不同。 |
| 會員與點數 | `members(id)` 已有固定 `demo-member`，依 `createApp(db, memberId)` 注入身分，可在整合測試換入第二位模擬會員。 `point_transactions` 支援帶符號的整數異動，並以 `source_kind + source_id` 去重。 |
| 函式 | 兌換寫入交易重用 `pointBalance(db, memberId)` 與 `appendPointTransaction(db, entry)`。會員讀取重用 `memberPoints(db, memberId)`，它在讀取交易中回傳餘額及全部帶符號的異動。餘額持續由台帳加總。 |
| API | `GET /api/member/home` 已回傳 `balance`、`campaigns`、`displayTime`。`GET /api/member/points` 已含負數異動的契約。品牌及門市用現有 `GET /api/member/brands/:id`、`GET /api/member/stores/:id`。Hono 的 Zod 輸入解析與 `HttpError` 可沿用。 |
| UI | 共用會員佈局及導覽在 `MemberLayout`，首頁已有精選區塊與餘額入口。 `PointsPage` 現在只顯示正數取得紀錄，#3 加上扣除區塊。商城、確認及票券頁可共用 `Card`、`Button`、`ButtonLink`、`Alert`、`Badge`、`Table` 和 `useLoad`，門市及品牌沿用既有頁面。 |
| 缺口 | 唯讀盤點隔離 SQLite 得到 `user_version=3`、13 張業務資料表，尚無兌換項目、票券或兌換紀錄。 |

[基準 seed 與資料表證據](MVP03-RESULTS.md#前置盤點基準) · [台帳實作](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/src/server/points.ts) · [既有 Hono 路由](https://github.com/LCWUHSIEN/UUPON.App/blob/082ab2e85da2414029296e008d491d8bcc66549b/src/server/app.ts)

## Migration 004 資料結構建議

| 資料表 | 欄位、關聯與約束 |
| --- | --- |
| `redemption_items` | `id` 主鍵、`product_id` 外鍵至 `products`、`kind` 枚舉 `product/coupon`、顯示標題、可選兌換條款、`point_cost` 正整數、`active`、可空的 `featured_rank` 及 `ticket_expires_on`。產品與品牌直接從產品主檔查詢。顯示標題用於區分「燕麥拿鐵」與「燕麥拿鐵兌換券」等同一產品的不同兌換項目。 |
| `redemption_item_stores` | `redemption_item_id` 和 `store_id` 複合主鍵及外鍵。上架項目至少有一個同品牌門市，於 seed、讀取資料與交易驗證時確保關聯一致。 |
| `redemptions` | `id` 主鍵、`member_id`、`item_id`、`brand_id` 外鍵、`request_id`、`point_transaction_id` 唯一外鍵、`points_spent` 正整數、品項名稱快照及 `at`。 `UNIQUE(member_id, request_id)`，用已扣點數及品項比對重送的原請求。每次成功兌換留一筆。 |
| `tickets` | `id` 主鍵、`redemption_id` 唯一外鍵、初始狀態 `unused`、可空的 `expires_on`。會員透過兌換紀錄取得，品牌與成本同樣透過兌換紀錄取得。每次成功兌換發一張票。 |
| `ticket_stores` | `ticket_id` 和 `store_id` 複合主鍵及外鍵，快照保存發券當下的適用門市 ID。之後商城門市名單改動，在會員端仍可查到該券原先的適用門市。 |

提案以 `unused/used` 作為可持久化狀態，#3 只會寫入 `unused`。有有效期限時，用 `displayDate(db)` 推算顯示狀態 `expired`，有效日當日仍可用。已使用優先於失效推算。到期日期在發券時保存，管理端展示時間是測試判斷基準。實際紀錄使用 `wallClock()`。#4 可按票券 ID 查發券會員、品牌、適用門市、到期日及狀態，再於核銷交易實作更新和紀錄。#5 可共用項目門市清單、票券查詢與狀態推算。若門市轉屬其他品牌，#4 的核銷資格仍需比對票券品牌與當下門市歸屬。

Migration 004 在既有 v3 後新增資料結構與外鍵，舊庫既有餘額、產品、活動及問卷紀錄照常保留。Seed 以外鍵反向順序清理票券門市、票券、兌換紀錄、商城門市與項目，再清理被參照的舊有資料。建議為會員歷程建立 `(member_id, at, id)` 索引，票券與兌換的 1:1 關聯和重送識別使用唯一索引。所有異動維持一份點數台帳。

## 原子交易與重送契約

1. 由伺服器使用現有模擬會員身分。Zod 解析 `itemId`、`requestId` 和 `expectedPoints`，其中 `expectedPoints` 用於確認畫面價格一致。伺服器讀取的項目價格才可作為扣點額。
2. 進入 `db.transaction(...).immediate()` 後，先以 `(member_id, request_id)` 查找已提交紀錄。若品項與確認價格相同，回傳原兌換 ID、原票券 ID 與原扣點 ID，附當前餘額。即使該品項後來停售或會員餘額已不足，既有成功仍可查回。相同 ID 對應不同品項或價格時回傳 409。
3. 新請求在交易內重新讀取上架狀態、適用門市、所需點數與 `pointBalance`。由共用純函式判斷品項參與資格、確認價格及餘額。價格變動、點數不足或項目不可兌換時只回傳業務錯誤。營業狀態由門市頁顯示，本提案允許會員先取得票券，現場核銷資格留給 #4。
4. 成功時先配置 `redemptionId`，以 `appendPointTransaction` 寫入 `sourceKind: "redemption"`、`sourceId: redemptionId`、`delta: -pointCost`、`campaignId: null`，使用回傳的台帳 ID 寫入兌換紀錄，接著建立票券及其適用門市。任一寫入失敗將整筆回滾。立即交易使同庫寫入序列化，後進者會看到先完成的扣點，兩個各自確認的請求仍不會花掉同一筆餘額兩次。
5. 會員每次在確認步驟發起一筆新交易時產生新的 `requestId`。雙擊、等候逾時或回應遺失時重送同一 `requestId`。送出中停用按鈕，失去回應時保留原 ID 與確認快照以重試，必要時可在分頁暫存待確認狀態供重新整理後復原。成功後清除暫存，主動再兌換才產生新 ID。已拒絕的請求沒有成功紀錄，後續重新確認可使用新 ID。若 SQLite 寫鎖等候逾時，建議回可重試的 503，保留原 ID。

## API 與會員操作草案

| 介面 | 契約 |
| --- | --- |
| `GET /api/member/home` | 追加 `featuredRedemptionItems`，依 `featured_rank` 和 ID 穩定排序。本提案沿用首頁的品牌類別篩選，保留既有餘額與活動欄位。 |
| `GET /api/member/redemption-items` | 回傳有效兌換項目，包含 `id, kind, title, pointCost, brand, stores` 與條款。點數不足的會員仍可瀏覽價格。 |
| `GET /api/member/redemption-items/:id` | 回傳單項詳細資料、可供確認的點數成本及目前餘額。未知或停售項目回 404。 |
| `POST /api/member/redemptions` | 請求為 `{ itemId, requestId, expectedPoints }`。新成功回 201，成功重送回 200。回應含 `redemptionId, ticketId, pointTransactionId, pointsSpent, balance` 與 `replayed`。餘額不足為 409 `insufficient-points`，價格改變為 409 `cost-changed`，重用 ID 為 409 `request-conflict`，已停售或無適用門市為 409 `item-unavailable`，不存在項目為 404，請求格式錯誤為 422。沿用 `{ error, violations }`，以 `violations[].code` 提供穩定原因。 |
| `GET /api/member/tickets`、`GET /api/member/tickets/:id` | 僅列出或取得目前會員持有的票券。回傳票券 ID、兌換 ID、品項名稱、狀態、日期、扣除點數及品牌與適用門市。未知或屬於其他會員的票券回 404。 |
| `GET /api/member/points` | 沿用餘額及帶符號的台帳。可新增可空的 `sourceLabel`，把 `redemption` 的來源 ID 連到兌換紀錄名稱快照並按會員匹配，供扣除紀錄顯示「燕麥拿鐵兌換券」。取得紀錄沿用原欄位與文案。 |

建議頁面路由為 `/rewards` 兌點商城、`/rewards/:id` 項目詳情與確認、`/tickets` 我的票券及 `/tickets/:id` 票券詳情。確認揭露品項、所需點數、目前餘額及適用門市。新兌換或成功重送均可前往同一張票，返回首頁與點數頁時讀取最新餘額。點數不足留在確認頁並顯示「兌換未成立，點數不足」。商城及票券以品牌和門市 ID 導向既有 `/brands/:id`、`/stores/:id`，營業資訊沿用門市詳情。

## 展示資料

- 已驗證的起點是 `demo-member` 初始 0 點，以管理端送審並核准既有草稿「雲豆咖啡新品問卷」。展示時間 `2026-12-20T10:00` 可從首頁參加，成功取得 50 點。隔離 E2E 的唯讀資料庫查詢也確認一筆 +50 台帳與餘額 50。 [唯讀查核](MVP03-RESULTS.md#前置盤點基準) · [點數頁截圖](../mvp-02/2-member-points.png)
- 建議以既有 `product-cloudbean-latte` 建立 40 點「燕麥拿鐵兌換券」及首頁精選位置，適用 `store-cloudbean-xinyi`，可另開 `store-cloudbean-daan` 作為多門市案例。另以 `product-cloudbean-beans` 建立 60 點商品兌換項目，讓商城同時展示兩種類型。換券後預期餘額 10 點，同券另一次獨立兌換應被拒絕。品項、價格、門市及餘額均使用模擬資料。
- 端到端測試可從初始 0 點出發，先驗證不足，再走 #2 問卷取得 50 點，完成確認後驗證一張未使用票券、扣除 40 點及品牌門市導流。剛好足夠與最後點數競爭可用 API 測試設定單一項目價格或種入隔離台帳資料。

## 預計異動檔案

| 層級 | 候選檔案 |
| --- | --- |
| 業務規則與契約 | 新增 `src/shared/redemption.ts`、`redemption.test.ts`，承載兌換資格、確認價格、點數檢查與票券狀態。更新 `src/shared/schemas.ts`。若採 `sourceLabel`，擴充 `src/shared/points.ts`。 |
| SQLite 與 Hono | 新增 `src/server/migrations/004_redemptions_and_tickets.sql`、`src/server/redemptions.ts`。更新 `src/server/seed.ts`、`app.ts` 與 `app.test.ts`，如需來源名稱與可重試錯誤，分別調整 `points.ts` 與 `errors.ts`。 |
| 會員介面 | 更新 `src/web/App.tsx`、`src/web/member/MemberLayout.tsx`、`MemberHome.tsx`、`PointsPage.tsx`。新增商城、項目確認、我的票券頁面及共用兌換卡，API 呼叫沿用 `src/web/api.ts`。缺少元件時只在 `src/web/ui/` 補足。 |
| 驗收與用語 | 新增 `e2e/redeem-points.spec.ts` 與 `docs/evidence/mvp-03/` 驗收證據。更新 GLOSSARY 的兌點商城、兌換紀錄及票券狀態用語。若團隊確認票券快照與冪等契約值得跨議題記錄，再依架構規則評估 ADR。 |

## TDD 實作順序

每步先建立可觀察的失敗案例，再做最小實作與回歸。以下是後續開發順序，本回合只跑既有基準。

| 順序 | 先寫的測試與成功條件 |
| --- | --- |
| 1. 共用規則及輸入 | 用 `src/shared/*.test.ts` 驗證正常、剛好足夠、餘額不足、確認價格變動、無適用門市及票券有效日邊界。以展示時間作判定，已使用票券不因展示時間移動而恢復未使用。 |
| 2. Migration 與商城查詢 | `app.test.ts` 驗證 v3 → v4 時既有會員、活動、產品及台帳資料保留，新項目引用既有主檔。測首頁精選排序、停售過濾、正確點數與品牌／門市，以及跨會員票券不可讀取。 |
| 3. 成功與失敗交易 | 用 `app.request()`、`:memory:` 驗證成功、剛好足夠、餘額不足與價格變動。比對扣點額、會員、兌換 ID、來源種類及台帳外鍵。餘額不足時台帳、兌換與票券均無新增。用測試專用 SQLite trigger 在建立票券時注入故障，確認已寫扣點和兌換紀錄完整回滾，排除故障後可重試。 |
| 4. 重送與競爭 | 相同 ID 兩次送出得到相同票券與異動，只一筆扣點；同 ID 異品項或異價格被拒絕；新 ID 可再成功一次。兩個不同 ID 同時競爭只夠一次兌換的餘額，成功一次且餘額非負。依 #2 方式另以隔離 SQLite 檔案及兩條獨立連線實證鎖定順序。 |
| 5. 會員 E2E 及回歸 | 從 #2 問卷累點走到首頁精選、商城確認、未使用票券及點數扣除紀錄，再由商城和票券前往正確品牌與門市。另測不足提示及餘額、票券維持原狀。保留現有 #1 發布／預算兩條與 #2 問卷發點一條 E2E，以及 120 項 Vitest 基準。 |

## 基準測試結果

以 `082ab2e85da2414029296e008d491d8bcc66549b` 的乾淨 Git archive 在隔離目錄執行。環境為 Node.js v24.22.3、npm 11.19.1、Vitest 5.1.2、Vite 8.4.4、Playwright 1.63.0 和 SQLite 3.54.1。

| 指令 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過。 [原始輸出](MVP03-RESULTS.md#前置盤點基準) |
| `npm test` | 5 個測試檔、120 項通過。 [原始輸出](MVP03-RESULTS.md#前置盤點基準) |
| `npm run build` | 通過，47 個模組轉換成功。 [原始輸出](MVP03-RESULTS.md#前置盤點基準) |
| `npm run e2e` | Exit 1，Playwright 缺少 Chromium Headless Shell v1243，3 個案例均停在啟動瀏覽器階段。 [原始輸出](MVP03-RESULTS.md#前置盤點基準) |
| `npm run e2e -- --config cloud-playwright.config.ts` | 系統 Chromium 156.0.8078.79，3 項全數通過，11.8 秒。包括活動發布、超預算阻擋、雲豆咖啡問卷發點。 [隔離設定](MVP03-RESULTS.md#前置盤點基準) · [原始輸出](MVP03-RESULTS.md#前置盤點基準) |

隔離設定沿用 #2 的執行方式，專案正式 Playwright 設定沒有變更。#2 的瀏覽器下載曾回 HTTP 403，本回合沿用其隔離方式並單獨保留本次預設指令的錯誤輸出。 [#2 當時的下載錯誤](MVP03-RESULTS.md#前置盤點基準) · [#1 首頁回歸截圖](MVP03-RESULTS.md#前置盤點基準)

## GPT 或維護者待確認

1. **商城品項。** 確認 40 點咖啡券、60 點商品的展示價格、精選排序、適用門市，以及商品品項是否同樣以未使用兌換票券交付。目前提案用同一個兌換流程涵蓋兩種品項。
2. **票券期限及門市快照。** 確認雲豆咖啡券展示期限，建議暫訂 2027-01-31（展示日期含當日）。確認票券使用發券時的適用門市名單，#4 另驗證核銷當下的門市與品牌資格。
3. **重送契約。** 確認以會員＋請求 ID 去重、同內容回原票券、異內容回 409，以及新請求 ID 可再次兌換。價格變更時需重新確認。請求冪等資料隨成功兌換紀錄一併保留。
4. **管理端範圍。** Issue #3 要求留存兌換紀錄，MVP 規格也有管理端查閱的整體故事。本方案以 #3 提供持久化紀錄及會員查閱，請維護者確認這一階段是否也需提供品牌／項目篩選的管理端查閱入口。

目前分支維持前置盤點狀態。Migration 004、正式功能與新增測試待審查通過後開始。
