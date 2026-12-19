# MVP 11 指定消費任務技術交接

## 驗證與點數

- 會員端透過 `GET /api/member/tasks/:id` 讀取指定消費資格、最低金額、餘額及當前模擬會員的 POS 清單。指定消費分支以 `kind: "purchase"` 識別。清單各筆含 `id`、`storeName`、`amountNtd`、`occurredAt`、`state` 及 `used`。`used` 由點數台帳查出。
- `POST /api/member/tasks/:id/purchase` 僅接受 `{ "transactionId": "demo-pos-180" }`。會員端使用伺服器選定的模擬會員。交易缺失與歸屬不符統一回傳 404。明確的業務拒絕回傳 409，錯誤結構沿用 `violations[].code`。輸入不符合 Zod schema 時回傳 422。成功回傳 201、進度、餘額與新增的點數異動。
- 伺服器在 SQLite immediate transaction 內使用 `taskGrantEligibility` 與 `grantUsage`，並透過 `purchase` 模板驗證資料庫內的交易證據。活動期間含首尾日期。消費時間與展示時間用台灣當地時間比較至分鐘。紀錄時間用 `wallClock`。
- 每筆成功發點都保存通過的 `task_verifications` 紀錄及正數台帳異動，兩者由 `verification_id` 關聯。點數來源使用既有 `sourceKind: "task-grant"` 和 `sourceId: "pos-transaction:<交易編號>"`。餘額由異動加總。管理端沿用 `GET /api/admin/campaigns/:id/task-records`，查看通過、拒絕原因與發點紀錄。
- 台帳唯一鍵 `(source_kind, source_id)` 保證同一筆 POS 交易跨活動最多成功發點一次。部分唯一索引 `(member_id, campaign_id)` 保證同一會員於同一活動最多成功領點一次。預期的業務拒絕只寫入驗證結果與原因，交易可用於其他符合條件的活動。非預期寫入錯誤會回滾驗證與發點。若未來企業允許優惠疊加，需重新評估全域去重規則、來源鍵與資料相容性。

## 部署與後續範圍

目前是 WIP，等待 PR #14 將 Migration 004 合併至 `main`。005 SQL 草稿保存在交付包的 `migration-draft/`。待正式導入後，示範資料由 seed 建立，包含待送審的雲豆咖啡指定消費活動及測試用交易。請在展示環境完成送審及核准並發布。受控部署應保留既有資料，重設式 seed 僅適用展示或測試資料庫。

本階段涵蓋虛構交易、展示會員及活動驗證。正式 POS 串接、真實會員識別以及退款後沖回已發點數須另行設計。既有 ADR 0003 已說明台帳及交易一致性。本候選沿用其約束，跨活動一次的產品決策記錄於本文件。

[ADR 0003](adr/0003-point-ledger-and-task-grants.md) · [MVP 02 交接](mvp02-points-handoff.md) · [MVP 11 驗收紀錄](evidence/mvp-11/MVP11-RESULTS.md)
