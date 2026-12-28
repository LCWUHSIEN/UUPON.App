# MVP 11 指定消費任務技術交接

## 驗證與點數

- 會員端透過 `GET /api/member/tasks/:id` 讀取指定消費資格、最低金額、餘額及當前模擬會員的 POS 清單。指定消費分支以 `kind: "purchase"` 識別。清單各筆含 `id`、`storeName`、`amountNtd`、`occurredAt`、`state` 及 `used`。`used` 由點數台帳查出。`redeemable` 是這個任務現在可以核銷的交易（用同一套規則檢查，取最近一筆，沒有就是 `null`）；任務頁用它展開 QR code，會員不必選交易。
- `POST /api/member/tasks/:id/purchase` 僅接受 `{ "transactionId": "demo-pos-180" }`。會員端使用伺服器選定的模擬會員。交易缺失與歸屬不符統一回傳 404。明確的業務拒絕回傳 409，錯誤結構沿用 `violations[].code`。輸入不符合 Zod schema 時回傳 422。成功回傳 201、進度、餘額與新增的點數異動。
- 伺服器在 SQLite immediate transaction 內使用 `taskGrantEligibility` 與 `grantUsage`，並透過 `purchase` 模板驗證資料庫內的交易證據。活動期間含首尾日期。消費時間與展示時間用台灣當地時間比較至分鐘。紀錄時間用 `wallClock`。
- 每筆成功發點都保存通過的 `task_verifications` 紀錄及正數台帳異動，兩者由 `verification_id` 關聯。點數來源使用既有 `sourceKind: "task-grant"` 和 `sourceId: "pos-transaction:<交易編號>"`。餘額由異動加總。管理端沿用 `GET /api/admin/campaigns/:id/task-records`，查看通過、拒絕原因與發點紀錄。
- 台帳唯一鍵 `(source_kind, source_id)` 保證同一筆 POS 交易跨活動最多成功發點一次。部分唯一索引 `(member_id, campaign_id)` 保證同一會員於同一活動最多成功領點一次。預期的業務拒絕只寫入驗證結果與原因，交易可用於其他符合條件的活動。非預期寫入錯誤會回滾驗證與發點。若未來企業允許優惠疊加，需重新評估全域去重規則、來源鍵與資料相容性。

## 部署與後續範圍

啟動伺服器時，既有執行器會以 `schema_migrations` 的檔名追蹤 Migration 005。只有 `user_version` 的資料庫會先補記已執行檔名，再建立 `pos_transactions`。升級保留原有會員、問卷、點數、兌換與票券。 [Migration 005](../src/server/migrations/005_pos_transactions.sql) · [ADR 0005](adr/0005-migration-runner-tracks-filenames.md)

重建獨立展示資料庫時使用 `npm run seed`，雲豆咖啡指定消費活動須完成「核准並發布」才會出現在會員端。展示交易包含 NT$180、NT$100、不適用門市、其他模擬會員、已取消與已退款等情境。已使用狀態可透過成功驗證 NT$180 交易重現。既有資料庫的一般升級只執行 migration。

本階段涵蓋虛構交易、展示會員及活動驗證。正式 POS 串接、真實會員識別以及退款後沖回已發點數須另行設計。既有 ADR 0003 已說明台帳及交易一致性。本次沿用其約束，跨活動一次的產品決策記錄於本文件。

[ADR 0003](adr/0003-point-ledger-and-task-grants.md) · [MVP 02 交接](mvp02-points-handoff.md) · [MVP 11 驗收紀錄](evidence/mvp-11/MVP11-RESULTS.md)
