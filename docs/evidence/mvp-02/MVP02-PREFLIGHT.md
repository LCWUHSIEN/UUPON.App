# MVP 02 開發前置盤點

盤點日期 2026-12-19（UTC）。實作、認領與 migration 編號協調留待 GPT 審查及簡宇宏確認。阿獻負責最終 PR 審查與議題驗收。

## Repository 與基準版本

| 項目 | 已確認 |
| --- | --- |
| Repository | `LCWUHSIEN/UUPON.App`，`origin` 為 GitHub HTTPS |
| 本地分支 | `work`，盤點前工作樹乾淨 |
| 基準 commit | `849817a946f0951050014f048f7a2325484aade0`，Add architecture guide, contributing flow and agent rules |
| 遠端 | `git ls-remote` 確認預設分支為 `main`，遠端 `main` 與本地 `HEAD` 同 SHA |
| 規格版本 | Issue #2 連到舊 `restart` 路徑，遠端未列出該分支。本盤點採用同一基準 commit 內的 `docs/mvp-spec.md` |

已閱讀 [AGENTS.md](../../../AGENTS.md)、[README.md](../../../README.md)、[CONTRIBUTING.md](../../../CONTRIBUTING.md)、[GLOSSARY.md](../../../GLOSSARY.md)、[架構說明](../../../docs/architecture.md)、[MVP 規格](../../../docs/mvp-spec.md)、[ADR 0001](../../../docs/adr/0001-typescript-hono-sqlite-single-package.md)、[ADR 0002](../../../docs/adr/0002-campaign-lifecycle-and-review.md) 及 [議題追蹤規則](../../../docs/agents/issue-tracker.md)。沿用 TypeScript 單套件、React + Vite、Hono、better-sqlite3、Zod 與既有 UI 元件，業務規則放在 `src/shared/`。 [基準 commit](https://github.com/LCWUHSIEN/UUPON.App/commit/849817a946f0951050014f048f7a2325484aade0)

## Issue #2 驗收、依賴與認領

交付範圍是會員從已發布活動進入任務中心，完成品牌問卷並取得測試點數。GitHub 驗收條件如下。

1. 任務頁顯示資格、完成條件、獎勵及進度，符合資格的會員可提交問卷。
2. 通過驗證後，點數餘額及取得紀錄更新，點鑽管理端可查看任務驗證與發點紀錄。
3. 未通過、重複領取、名額用盡或預算不足時不發點。問卷只使用模擬或去識別化資料。本次採用模擬資料。

GitHub 顯示 #2 為 Open，有 `ready-for-agent` 標籤、無 assignee、無留言。原生 Blocked by API 確認唯一前置依賴 #1 已以 Completed 關閉。#2 是 #3、#9、#11 的原生前置議題。正式開發前依貢獻流程確認指派，從核定的 `main` 基準開議題分支 `issue-2-survey-points`。 [#2](https://github.com/LCWUHSIEN/UUPON.App/issues/2) · [#1](https://github.com/LCWUHSIEN/UUPON.App/issues/1) · [#3](https://github.com/LCWUHSIEN/UUPON.App/issues/3) · [#9](https://github.com/LCWUHSIEN/UUPON.App/issues/9) · [#11](https://github.com/LCWUHSIEN/UUPON.App/issues/11)

Issue #2 的驗收與規格的使用者故事 3、5、7、20，以及「點數與核銷」決策一致。規格「尚無可執行的測試套件」是基準現況記載已過時，見實測結果。規格另提示沿用舊 HTML 管理端原型前須先取得原型，本提案接續本基準已有的 React 管理端。

## 既有 SQLite 與規則

| 資料或行為 | 本基準現況 |
| --- | --- |
| Migration | `001_init.sql` 建立 9 張業務表。`002_categories.sql` 寫入 5 個固定品牌類別。唯讀查核現有 `data/uupon.db`，`PRAGMA user_version` 為 2，業務表與 SQL 一致。 |
| 設定與目錄 | `settings` 存展示時間。`categories`、`brands`、`products`、`audiences`、`stores` 維護品牌類別、品牌、產品與服務、目標客群及門市。目標客群目前沒有與活動或會員建立關聯。 |
| 活動與任務 | `campaigns` 每筆活動只有一個 `template_id`，`template_fields` 為 JSON，另有期間、獎勵、名額、預算與版位。`campaign_stores` 為活動和門市關聯。`campaign_log` 留存活動異動、操作者與實際時間。 |
| 品牌問卷 | `templates.ts` 已登記 `survey`，題目是 `questions` 文字清單，允許 1–10 個非空白題目，最長 90 天，獎勵 1–200 點。現有審核會略過空白及非字串題目。 |
| 指定消費 | `purchase` 已有 `minSpend` 正整數設定，最長 90 天、獎勵 1–500 點。現況涵蓋活動設定與審核。 |
| 審核及可見性 | `campaign.ts` 檢查欄位、門市歸屬、期間、模板限制及 `reward × quota ≤ budget`。`lifecycle.ts` 定義狀態轉換及會員可見性，開始日和結束日皆納入期間，結束狀態由展示時間推算。 |
| 缺少的資料 | 尚無會員識別、問卷回覆、任務驗證、點數餘額或點數異動紀錄。既有 seed 使用虛構雲豆咖啡與麥穗烘焙所，已有一筆已發布的麥穗問卷供回歸。 |

`db.ts` 開啟 WAL 和外鍵，依 SQL 檔名排序，用 `user_version` 當作已執行檔案數，每檔與版本更新各用一筆交易。`settings.ts` 提供台灣時間的 `getDisplayTime()` 與 `displayDate()`，未設定時由既有函式回退至當下台灣時間。示範資料固定為 `2026-12-20T10:00`。記錄時間沿用 `wallClock()`，業務判定傳入展示日期。 [Migrations](../../../src/server/migrations/) · [模板](../../../src/shared/templates.ts) · [審核](../../../src/shared/campaign.ts) · [活動狀態](../../../src/shared/lifecycle.ts) · [設定](../../../src/server/settings.ts)

## 既有 API、頁面與測試

| 範圍 | 既有介面與行為 |
| --- | --- |
| 共用 | `GET /api/settings`、`PUT /api/settings/display-time`、`GET /api/categories`、`GET /api/templates` |
| 點鑽管理端目錄 | `GET/POST /api/admin/{brands,products,audiences,stores}`、`PUT /api/admin/{brands,products,audiences,stores}/:id` |
| 點鑽管理端活動 | `GET/POST /api/admin/campaigns`、`GET/PUT /api/admin/campaigns/:id`、`POST /api/admin/campaigns/:id/actions`。詳情已回傳審核違規與活動紀錄。 |
| 會員端 | `GET /api/member/home?category=…`、`GET /api/member/brands?category=…`、`GET /api/member/brands/:id`、`GET /api/member/stores/:id`。活動卡資料含模板、獎勵、期間、版位及品牌與門市。 |
| 頁面 | 首頁、任務中心 `/tasks`、品牌目錄、品牌及門市頁皆存在。`/tasks` 依版位分組既有活動。共用活動卡的活動名稱目前連到品牌頁。管理端活動詳情已有活動紀錄表。 |
| 自動測試 | `campaign.test.ts` 驗證審核與模板，`lifecycle.test.ts` 驗證狀態、角色操作與可見性，`hours.test.ts` 驗證營業時間，`app.test.ts` 驗證發布、目錄和會員瀏覽。Playwright 有兩條發布主線及超預算無法發布情境。 |

[Hono 路由](../../../src/server/app.ts) · [會員查詢](../../../src/server/member.ts) · [React 路由](../../../src/web/App.tsx) · [API 整合測試](../../../src/server/app.test.ts) · [Playwright 測試](../../../e2e/publish-campaign.spec.ts)

## Migration 與資料模型提案

下一個候選編號為 `003`，須由阿獻協調後才能使用。以追加 SQL migration 導入下列資料，沿用已合併的 `001`、`002` 與現有 runner。掃描按檔案順序套用，合併前須重新核對 `main` 上的順序與編號。

| 資料表候選 | 資料與約束 |
| --- | --- |
| `members` | 最小模擬會員，只存不透明 ID。本次由伺服器選用固定示範會員，起始 0 點。Migration 初始化固定 ID，使已存在品牌資料的 v2 DB 升級後即可使用。Seed 可重建同一 ID。 |
| `survey_responses` | 回覆 ID、活動 FK、模擬文字回覆及題目快照、實際建立時間。保留題目順序及穩定回覆 ID，便於 #9 從單一活動回查。只儲存通過且實際發點的回覆，原文與會員識別可分開查詢，摘要來源介面留待 #9。 |
| `task_verifications` | 每次可歸屬至既有活動的業務驗證，含活動 FK、會員 FK、任務模板、結果碼、可為空的回覆 FK、展示時間與紀錄時間。失敗仍有原因紀錄，無效原始 payload 及回覆內容不寫入此表。 |
| `point_transactions` | 逐筆記錄會員 FK、帶正負方向的整數點數、來源種類、來源 ID、活動 FK（來源無活動時可為空）、驗證 FK 與實際時間。#2 寫入正值發點。來源去重及成功發點的部分唯一索引保證 `member_id + campaign_id` 發點一次。 |

餘額以台帳 `SUM(delta)` 計算，沒有紀錄時為 0。現階段由此避免維護兩份餘額，#3 可沿用同一會員台帳。對活動發點彙總及會員驗證、異動歷程建立相應索引，依活動查錄並以實際時間與 ID 穩定排序。Migration 不需重建活動資料或回填假發點紀錄。Seed 在刪除會員與活動前，依外鍵由子表到父表清理，新增可重跑的雲豆咖啡情境並保留原有麥穗回歸情境。

## 資格、驗證與點數交易

1. **讀取資格。** 伺服器以固定模擬會員身份取活動與領取進度，使用 `displayDate()` 和共用活動可見性規則。共用規則另確認起訖日期齊全、模板可提交、設定有效，以及會員尚未領取、仍有名額與預算。任務詳情使用相同規則顯示完成條件及當前不可提交的原因。
2. **驗證輸入。** Zod 驗證請求外形、題目索引及回覆範圍。品牌問卷的共用規則按既有模板題目清單正規化，要求每個有效題目恰有一筆非空白的合格模擬回覆，拒絕額外、漏答或重複題目。建議以每題可選的預設模擬文字供展示，送出回覆代碼，伺服器只接受允許值並解析成可供 #9 回查的文字。
3. **提交及重查。** 解析請求後，在 `db.transaction(...).immediate()` 內重新讀取活動、展示時間、會員已領取狀態及活動既有發點彙總。只計入該活動成功的發點，扣點與失敗嘗試不佔活動名額或預算。共享規則檢查 `issuedCount + 1 ≤ quota` 和 `issuedPoints + reward ≤ budget`，邊界剛好相等時允許本次發點。獎勵、會員身份、名額及預算由伺服器資料決定。
4. **成功或失敗。** 成功時在同一交易新增回覆、通過驗證與台帳，回傳餘額、取得紀錄與已完成進度。預期業務拒絕在交易中寫入原因後正常提交，交易外轉成 `HttpError`，以保留失敗的驗證紀錄。未知活動和壞 JSON 等無法歸屬的請求直接回應錯誤。寫入中途發生例外則整筆回滾。資料庫寫入鎖序列化競爭請求，唯一索引保障一次發點。若回應遺失，重新提交取得已領取狀態，重新載入可讀取已提交的餘額與進度。
5. **後續議題。** #3 可在兌換交易內重查台帳餘額、寫扣點、建票與兌換紀錄。#9 可按活動和回覆 ID 取模擬文字原文，摘要暫時失敗時仍能回查。#11 以交易證據取代問卷證據，沿用共用發點限制、台帳與驗證紀錄，交易證據唯一規則由 #11 設計。#2 實作僅涵蓋品牌問卷及其必要的共用介面。

## API、頁面及預計修改檔案

| 介面提案 | 可觀察行為 |
| --- | --- |
| `GET /api/member/tasks/:campaignId` | 回傳可見活動的資格、題目、完成條件、獎勵及進度。不可見或不存在的活動回 404。名額或預算用盡的可見活動仍可說明原因。 |
| `POST /api/member/tasks/:campaignId/survey` | 回傳成功進度及點數異動。422 表示輸入或回答不合格，409 表示已領取、名額或預算用盡，或讀取後活動狀態改變。沿用 `HttpError`，用穩定原因碼對應會員提示與管理端查閱。 |
| `GET /api/member/points` | 回傳目前餘額與點數取得紀錄。首頁顯示餘額並可前往會員點數頁。 |
| `GET /api/admin/campaigns/:id/task-records` | 回傳該活動的驗證結果及發點紀錄。包含模擬會員識別、結果與原因、發點額及時間，可交叉比對。 |

| 層級 | 預計修改 |
| --- | --- |
| 共用 | 新增 `src/shared/task-verification.ts`、`src/shared/points.ts` 及對應單元測試，更新 `schemas.ts` 與 `templates.ts`。模板提供題目及問卷驗證所需描述，沿用既有登記表與可見性規則。若缺期間資料需共用防護，調整 `lifecycle.ts` 並測試。 |
| API 與資料庫 | 在 `src/server/app.ts` 掛路由，新增 `tasks.ts`、`points.ts` 管理查詢及 SQLite 交易與台帳。視必要調整 `member.ts` 供首頁或任務查詢複用，更新 `seed.ts`，新增協調過的 migration，在 `app.test.ts` 加整合測試。 |
| 會員端 | 更新 `src/web/App.tsx`、`api.ts`、`member/CampaignCard.tsx`、`TaskCenter.tsx`、`MemberHome.tsx`，新增 `member/TaskDetail.tsx`、`PointsPage.tsx`。提供 `/tasks/:campaignId`、`/points`，在活動卡新增參與入口並保留原有品牌與門市連結。提交中停用按鈕，成功後更新進度及點數，失敗時顯示原因。使用既有 `src/web/ui/` 元件。 |
| 點鑽管理端與驗收 | `src/web/admin/CampaignEditor.tsx` 的活動詳情加入任務驗證與發點紀錄，沿用活動紀錄及表格元件。新增 `e2e/survey-points.spec.ts` 與驗收截圖。實作時更新 `GLOSSARY.md` 的新用語，依架構文件條件評估是否需為台帳與領取唯一鍵補 ADR。 |

## TDD 測試清單與實作順序

每步先寫能失敗的測試，確認失敗原因後做最小實作，通過後再重構。

| 順序 | 必要測試 |
| --- | --- |
| 1. 共用規則 | 已發布且介於展示開始日和結束日可參與，包含首尾日期。涵蓋未開始、逾期、下架、草稿／待審核、缺期間與模板不符。驗證既有題目正規化及回覆完整性，涵蓋漏答、空白、超長或非法代碼、額外題目及重複題目。名額和預算各自測等於上限與超出上限，已領取及設定無效皆阻擋。 |
| 2. Migration 與成功 API | 在 `src/server/app.test.ts` 以 `app.request()`、`:memory:` 驗證新資料庫與保留既有活動資料的 v2 升級。驗證種子可重建、外鍵有效。成功提交後驗證餘額、取得紀錄、進度與活動管理端的驗證及發點資料一致，其他活動的紀錄不混入。 |
| 3. API 拒絕與一致性 | 錯誤 JSON、不完整回覆、不可參加、展示時間變更、活動下架、重試、最後一個名額競爭均覆蓋，另用合成資料獨立觸發預算不足。敗案查核台帳、有效回覆與餘額均未增加，驗證原因可查。用明確注入的資料庫寫入失敗檢查整筆回滾，然後重試成功。一個要求重送及兩個模擬會員爭用名額分開驗證。多連線互斥如需實證，可用隔離暫存 SQLite 做操作驗證。 |
| 4. 會員端、管理端與 E2E | 從已發布的雲豆咖啡活動進入任務，查看資格、完成條件、獎勵及進度。提交後重新整理並查餘額及取得紀錄，驗證重送不增點、阻擋時有可見提示，管理端可在同活動查驗證與發點。重新執行 `npm run typecheck`、`npm test`、`npm run e2e` 並保存本議題證據。 |

## 待確認事項與風險

- **資格與模擬會員。** 建議本次以一個固定模擬會員展示，符合可見性、模板與尚可領取即可參與。既有 `audiences` 只是目錄資料，若驗收期待依目標客群限制、切換模擬會員或保存多次未通過進度，請在實作前確認規則。
- **問卷內容與 #9 資料範圍。** 確認採用伺服器白名單的預設模擬文字，及 #9 是否只需要成功發點回覆。若要保留回答完成但因名額或預算未發點的回覆，須先確認資料採計與會員提示。展示問卷及題目設定皆使用虛構內容。
- **名額與預算通常一起受限。** 核准已要求 `獎勵 × 名額 ≤ 預算`，且活動發布後不可編輯。標準固定獎勵活動通常先達名額，預算獨立不足須用合成資料測試。併發檢查仍須分別維護兩個上限。兩者同時不足的畫面建議優先顯示名額用盡。
- **既有資料與時間。** `isVisibleToMembers()` 目前在標記已發布但缺日期的資料上可能回傳可見，發點必須拒絕缺日期及不完整設定。移動展示時間可改變活動可見性，已發點與已領取的依據仍是台帳，須測試回撥後不可重領。
- **開工門檻。** GPT 審查與簡宇宏確認本提案後，再依貢獻流程完成 GitHub 指派，由阿獻協調 migration 編號。所有 API 和頁面名稱、資料表、合格回覆及失敗紀錄策略均為本盤點提案。

## 基準測試結果

測試基準為 `849817a946f0951050014f048f7a2325484aade0`，Node.js v24.22.3、npm 11.19.1。使用工作區既有相依套件。

| 指令 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過，exit 0。 |
| `npm test` | 通過，4 個測試檔、80 個測試。 |
| `npm run e2e` | 原指令 exit 1。Playwright 1.63.0 的 Chromium headless shell v1243 未安裝，兩個測試均在啟動瀏覽器時失敗，未執行頁面斷言。 |
| `npm run e2e -- --config cloud-playwright.config.ts` | 通過，2 個既有測試，9.2 秒。從同一基準 commit 建立的隔離拷貝執行，額外設定使用系統 Chromium 156.0.8078.79。第一次覆寫設定重跑遇到前次留下的 Vite 程序鎖，確認連接埠無程序監聽後，只在隔離設定加入 `--bypass-lock`，再次執行成功。 |

隔離測試使用自身的 SQLite 檔案與截圖路徑。Repository 工作樹只新增本文件。
