# MVP 03 兌點商城與票券交接

本議題交付模擬商品和優惠券兌換。商品與優惠券均交付未使用票券。點數台帳及其餘額契約承接 Issue #2。 [ADR 0003](adr/0003-point-ledger-and-task-grants.md) · [MVP 02 台帳交接](mvp02-points-handoff.md) · [Migration 004](../src/server/migrations/004_redemptions_and_tickets.sql)

## #4 核銷使用的資料與狀態

- `tickets.id` 是完整票券編號，顯示於會員票券詳情及管理端兌換紀錄。`tickets.redemption_id` 唯一連到 `redemptions.id`，可取得會員、發券時品牌、品名、扣點數與扣點 ID。會員 API 以會員約束查詢，跨會員查詢回傳 404。
- `tickets.status` 持久化 `unused` 或 `used`。`ticketStatus(status, expiresOn, today)` 判定會員端及管理端顯示狀態。未使用且展示日期晚於 `expires_on` 時為 `expired`，效期當日仍有效。沒有日期的票券不受日期限制，已使用狀態優先。日期會從展示時鐘取得，實際異動時間記錄 `wallClock()`。
- `ticket_stores` 保存發券當下的適用門市 ID，查詢沿用現有門市主檔名稱。商城項目改門市名單後，歷史票券仍使用發券快照。門市後續改隸品牌時，核銷應比對發券品牌與當下門市歸屬，再依 #4 確認拒絕條件。
- #4 可在交易內重查票券狀態、展示日期及門市條件，並以 `unused` 為更新前置條件，與核銷紀錄一併寫入，以維持一次核銷。在 #3 中，已使用狀態可由讀取路徑展示，現階段只有發券寫入路徑。 [#4](https://github.com/LCWUHSIEN/UUPON.App/issues/4)

## #5 折抵搜尋可使用的資料

| 查詢／契約 | 用途 |
| --- | --- |
| `redemptionItems(db, category, featuredOnly)` 及 `GET /api/member/redemption-items` | 取得目前可出售的兌換項目、品項種類、售價、品牌與適用門市。查詢按展示日期排除過期，名單來自 `redemption_item_stores`。 |
| `pointBalance(db, memberId)` | 查目前台帳總餘額，判斷可否先兌券。 |
| `memberTickets(db, memberId, ticketId?)` 及會員票券列表、詳情 API | 回傳 `itemId`（`redemptions.item_id`）、發券品牌、狀態與適用門市快照。選擇已持有的有效票券時使用 `ticket_stores`，判斷尚未持有的優惠時使用 `redemption_item_stores`。 |
| `stores`、既有門市 API、`src/shared/hours.ts` | 可取得經緯度、展示時間下的營業狀態與門市連結。#5 仍需依其驗收條件處理距離、營業時間、門市資格及折抵狀態。 |

判斷會員是否持有指定優惠時，先用票券 `itemId` 精確匹配兌換項目 ID，再確認票券狀態為 `unused`、發券品牌和優惠品牌相符，以及目標門市 ID 在票券的適用門市快照中。以當前門市品牌和營業條件進一步判斷是否「現在可用」。同品牌、同名或同產品的不同兌換項目各有自己的 ID；商城更名、停售或修改門市名單後，仍可用票券 `itemId` 回查原項目，並保留發券時的名稱與門市範圍。

[#5](https://github.com/LCWUHSIEN/UUPON.App/issues/5)

## 兌換冪等、台帳與原子交易

- `POST /api/member/redemptions` 收 `{ itemId, requestId, expectedPoints }`，會員由伺服器提供。SQLite 對 `(member_id, request_id)` 加唯一限制。相同品項與確認價格重送時回原兌換、台帳與票券 ID，`balance` 表示當前餘額；同 ID 但不同品項或確認價回 409。成功請求永久隨兌換紀錄保存，主動再換使用新 ID。
- 會員端以 `sessionStorage` 保存同一瀏覽器分頁的待確認請求，用於網路中斷及重新整理。每次確認保存品項、確認價與 UUID，再送出。已知拒絕清除該次待確認資料，價格改變會重讀報價及要求再確認。未確定回應則保留原請求，使用同一 ID 重送。
- 新兌換於 SQLite `BEGIN IMMEDIATE` 內重查項目狀態、門市、期限、扣點價及餘額。先以 `appendPointTransaction` 寫負數異動，再寫兌換、票券和門市快照。後續寫入失敗完整回滾；餘額由 `pointBalance` 或 `memberPoints` 加總。台帳 `source_kind = "redemption"`、`source_id = redemptions.id`、`campaign_id = NULL`，兌換紀錄再以 `point_transaction_id` 關聯回台帳。 [兌換實作](../src/server/redemptions.ts) · [票券及兌換共用規則](../src/shared/redemption.ts)

## ADR 0004 與後續維護限制

票券適用門市依發券當下快照，與持續讀取商城的即時門市是兩個不同的契約。快照保障既有票券可追溯，成本是多保存一組門市關聯。將冪等鍵寫在兌換紀錄而非短期快取，同一筆提交可長期重試，但成功紀錄須保留原品項及確認價。這兩項決定已由維護者正式採用為 ADR 0004。後續 ADR 自 0005 起依團隊規範協調。

- **#4、#5 示範資料。** Migration 004 內既有示範資料維持原樣。後續展示資料由 seed 或各議題的測試資料建立，勿擴大在 migration 建立示範資料的做法。
- **#4、#5 停用品項。** 停用兌換項目時採停售，保留品項 ID、歷史票券及兌換紀錄，以便核銷及搜尋流程追溯原項目。停售項目應從可兌換清單排除，已發券仍依原票券狀態、效期及門市快照判定。

[ADR 0004 發券快照與兌換冪等](adr/0004-ticket-snapshots-and-redemption-idempotency.md)
