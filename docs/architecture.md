# 架構說明

這份文件用最簡單的方式，告訴你這個專案長什麼樣子、哪些地方不能亂動。看完就能開始工作。

給 AI 工具看的精簡版在 [AGENTS.md](../AGENTS.md)，內容一致。

## 1. 這個專案在做什麼

想像一間「集點商店街」：

- **店家**（品牌）想辦活動，例如「填問卷送 50 點」。
- **點鑽人員**負責把活動寫好、檢查、公布。
- **會員**在手機上看到活動，完成任務、拿點數、換優惠券，再到店裡用。

這個專案就是商店街的**手機畫面**（會員端）和**後台**（點鑽管理端）。目前用的都是**假資料**，不會碰到真的會員或真的錢。

## 2. 一張地圖：三層，各做各的事

用一間餐廳來比喻：

```
   ┌────────────────────────────────────────────┐
   │  櫥窗與菜單   src/web      客人看到、點擊的畫面     │
   └───────────────────┬────────────────────────┘
                       │ 用網路送出請求（/api/...）
   ┌───────────────────▼────────────────────────┐
   │  櫃台         src/server   接單、記帳、去倉庫拿東西 │
   └───────────────────┬────────────────────────┘
                       │ 讀寫
   ┌───────────────────▼────────────────────────┐
   │  倉庫         SQLite 檔案   data/uupon.db       │
   └────────────────────────────────────────────┘

   ┌────────────────────────────────────────────┐
   │  規則手冊     src/shared   「這樣可不可以？」的答案 │
   │  櫥窗和櫃台都翻同一本，所以答案一定一樣            │
   └────────────────────────────────────────────┘
```

| 比喻 | 資料夾 | 它負責什麼 |
| --- | --- | --- |
| 櫥窗與菜單 | `src/web/` | 畫面。會員端在 `member/`，後台在 `admin/` |
| 積木 | `src/web/ui/` | 按鈕、卡片、輸入框這些小零件。畫面只能用這些積木蓋 |
| 櫃台 | `src/server/` | API（網路上的服務窗口）、資料庫、示範資料 |
| 規則手冊 | `src/shared/` | 活動能不能通過審核、能不能發布、任務長什麼樣、店有沒有開 |
| 倉庫 | `data/uupon.db` | 資料存放的地方，是一個檔案，不用另外安裝資料庫 |
| 考試 | `e2e/`、`*.test.ts` | 自動檢查程式有沒有壞掉 |

### 使用的工具

| 用途 | 工具 |
| --- | --- |
| 語言 | TypeScript（前後端都用同一種，能共用規則） |
| 畫面 | React + Vite，元件正在換成 Astryx（[ADR 0009](adr/0009-astryx-ui-layer.md)） |
| API | Hono（輕巧的網路服務框架） |
| 資料庫 | SQLite（用 SQL 檔案改資料表，不用 ORM） |
| 驗證輸入 | Zod |
| 測試 | Vitest（規則和 API）、Playwright（真的開瀏覽器操作） |

原因寫在 [ADR 0001](adr/0001-typescript-hono-sqlite-single-package.md)。

## 3. 一個活動的旅程

活動從建立到結束，會經過這些狀態。規則寫在 `src/shared/lifecycle.ts`，詳細原因在 [ADR 0002](adr/0002-campaign-lifecycle-and-review.md) 與 [ADR 0011](adr/0011-single-operator-role-reviews-ai.md)。

```
AI 產生 ──送審──▶ 待審核 ──核准並發布──▶ 已發布 ──時間到──▶ 已結束
                    │                      ▲  └──下架──▶ 已下架
                   退回                    │
                    ▼                      │
手動建立 ────────▶ 草稿 ───核准並發布──────┘
 草稿、待審核 ──取消──▶ 已取消
```

幾個重點：

- **核准並發布是一個動作**，不是兩步。按下去時，會先把所有審核規則檢查一遍，有一條沒過就不會發布，活動停在原本的狀態。
- **退回、取消、下架一定要寫原因**，原因會記在活動紀錄裡。
- **已取消、已下架不能復原**。
- **會員看得到活動的條件**：狀態是「已發布」，而且「展示時間」落在發布日到結束日之間。從發布日起看得到，從開始日起才能參加；沒有填寫發布日時，兩者是同一天。都由日期推算，不需要背景排程程式（[ADR 0023](adr/0023-publish-date-derived-scheduling.md)）。
- **還沒到發布日的活動可以取消排程**，附原因回到草稿改期。會員看得到之後只能下架。
- **展示時間**是這個平台的「假想的現在」。管理者登入後台，在右上角的「帳號」可以調整，這樣測試時不用真的等到明天。

## 4. 不能亂動的骨架

這幾條是專案的「承重牆」。動到它們，別人的功能可能會跟著壞掉。如果你覺得某一條應該改，**先停下來，找維護者討論**，不要自己偷偷改。

| # | 骨架 | 為什麼 | 怎麼做才對 |
| --- | --- | --- | --- |
| 1 | **規則只放 `src/shared/`** | 規則寫在兩個地方，遲早會不一樣。畫面說可以、櫃台卻說不行，就出問題了 | 要新增規則，改 `shared`，並且補測試 |
| 2 | **引用方向：`web → shared`、`server → shared`** | `web` 和 `server` 互相引用，就會纏成一團，改一個壞兩個 | `web` 和 `server` 需要共用的東西，搬到 `shared` |
| 3 | **畫面只用 `src/web/ui/` 的積木** | 介面用的是 Astryx，積木集中在一處，升級或替換才換得動 | 畫面不寫 `style=`、`className=`，也不直接用 `<input>` 這類原生元素；缺積木就去 `ui/` 新增 |
| 4 | **新增任務種類 = 新增一個模板** | 如果每個種類都要改編輯器，改一處就要動很多檔案 | 在 `src/shared/templates.ts` 加一筆，欄位和限制寫在模板裡 |
| 5 | **改資料表只能新增 migration** | 別人的資料庫已經用舊的 SQL 建好了，改舊檔案不會再執行，大家的資料庫會長得不一樣 | 在 `src/server/migrations/` 新增下一個編號的檔案，已合併的不能改；執行器以檔名記錄進度（[ADR 0005](adr/0005-migration-runner-tracks-filenames.md)）；仍請依**合併順序**取號，做法見 [CONTRIBUTING.md](../CONTRIBUTING.md) |
| 6 | **判斷「現在」用展示時間** | 用真實時間，測試就沒辦法模擬「活動開始了」 | 用 `getDisplayTime()` 或 `displayDate()`，規則裡不寫 `new Date()` |
| 7 | **輸入要驗證，錯誤要用 `HttpError`** | 壞資料進了資料庫，之後很難清 | Zod schema 放 `src/shared/schemas.ts` |
| 8 | **用語照 [GLOSSARY.md](../GLOSSARY.md)** | 同一件事有三種叫法，大家會吵架，AI 也會搞錯 | 新詞先加進詞彙表 |

### 之後的議題會遇到的鐵則

這些是規格要求的，現在還沒做到，但做的時候一定要遵守：

- **AI 只負責理解和生成，不能決定資格。** 誰能拿點數、哪間店能折抵，由規則決定。換模型供應商時，規則一個字都不用改。AI 的金鑰只放在伺服器端，不能出現在程式碼或瀏覽器裡。AI 壞掉時要有退路（搜尋退回關鍵字、摘要失敗仍可看原文）。展示用的假 AI 輸出要標明「只驗證操作流程」。
- **點數和票券不能算錯。** 扣點和建立票券要在同一個資料庫交易裡完成，要嘛一起成功，要嘛一起失敗。一張票券只能核銷一次。每次點數或票券有變動，都要留紀錄。

## 5. 我想做某件事，要改哪裡？

| 我想… | 改這裡 | 記得 |
| --- | --- | --- |
| 新增一種任務（例如「打卡」） | `src/shared/templates.ts` 加一個模板 | 補規則測試。表單會自己根據模板畫出來。證據是 POS 交易或票券紀錄時沿用 `purchase`、`ticket`（[ADR 0024](adr/0024-task-templates-verified-by-existing-records.md)）；要用新的證據才需要新增 API 與任務頁 |
| 新增一條審核規則 | `src/shared/campaign.ts` | 補 `campaign.test.ts` |
| 新增活動狀態或動作 | `src/shared/lifecycle.ts`，並更新 GLOSSARY 和 ADR 0002 | 這是大改動，先討論 |
| 新增一個畫面 | `src/web/admin/` 或 `src/web/member/`，並加路由：會員端在 `src/web/App.tsx`，管理端在 `src/web/admin/AdminApp.tsx` | 只用 `ui/` 的積木 |
| 新增一個按鈕或輸入框的樣式 | `src/web/ui/` | 不要在畫面裡直接寫樣式 |
| 更換任務圖卡的商品圖 | `src/web/member/images/` 與 `src/web/ui/campaignImage.ts`；商城商品與品牌商標看 `redemptionImage.ts` | 商品放在畫面右側，見 ADR 0012。這是沒有上傳時的示意圖；活動圖片在活動編輯頁更換，品牌活動圖與商品圖在「品牌與門市」更換（ADR 0013） |
| 新增一個 API | `src/server/app.ts` 加路由，輸入 schema 放 `src/shared/schemas.ts`，邏輯放 `src/server/` 的對應檔案 | 補 `app.test.ts` |
| 新增一個資料表或欄位 | `src/server/migrations/` 新增下一個編號的 `.sql` | 同時更新 `seed.ts` 的示範資料 |
| 新增示範資料 | `src/server/seed.ts` | 跑 `npm run seed` 確認 |

## 6. 怎麼知道自己沒弄壞東西

跑這一個指令，全部過了才算數：

```bash
npm run check
```

它會依序做這些事，任何一步失敗就停下來：

| 步驟 | 單獨執行 | 檢查什麼 |
| --- | --- | --- |
| 型別檢查 | `npm run typecheck` | 型別有沒有對 |
| 骨架規則 | `npm run check:architecture` | 引用方向（骨架 2）、畫面有沒有偷寫 `style=`、`className=`、原生表單元素，或直接引用 Astryx（骨架 3）、有沒有比對 `templateId`（骨架 4）、規則裡有沒有用 `new Date()` 或 `Date.now()`（骨架 6） |
| Migration | `npm run check:migrations` | 有沒有修改或刪除已經合併的 migration、編號有沒有重複（骨架 5）。會和 `origin/main` 比較，請先 `git fetch` |
| 規則和 API 測試 | `npm test` | |
| 建置 | `npm run build` | 畫面能不能打包 |
| 端到端測試 | `npm run e2e` | 真的開瀏覽器，把主要流程走一遍 |

GitHub 上的自動測試（CI，`.github/workflows/ci.yml`）在每個 PR 都會跑同樣的步驟，失敗會顯示紅色叉叉。合併進 `main` 後只跑快速檢查，不重跑端到端測試，所以合併前要先併入最新的 `main`。

### 截圖

`npm run e2e` 的截圖存到 `test-results/evidence/`（不進版控），所以平常跑測試不會改到已提交的截圖。畫面真的改了、要更新驗收證據時，才執行 `npm run e2e:evidence`，它會把截圖寫進 `docs/evidence/`，再把有變的截圖一起提交。

### 自動檢查的限制

骨架規則檢查是用文字比對，抓得到常見的寫法，但不是萬能的。例如把規則複製到頁面裡（骨架 1）、用語不一致（骨架 8）就抓不到，審查時還是要看。真的需要例外時，寫在 `scripts/check-architecture.mjs` 的 `allowed` 清單並附上理由，讓審查的人看得到。

## 7. 什麼時候要寫 ADR

ADR 是「架構決定紀錄」，放在 `docs/adr/`，記下**為什麼**這樣做。三個條件**都符合**才寫：

1. **很難反悔**：之後想改，代價很大。
2. **看了會疑惑**：以後的人會想「為什麼要這樣做？」
3. **有真正的取捨**：當時有其他選項，選這個是有原因的。

寫法很簡單：一段話說明「背景、決定、原因」，需要的話再加「其他選項」。編號接續下去，例如 `0003-xxx.md`。

## 8. 想知道更多

| 想知道 | 看這裡 |
| --- | --- |
| 產品要做什麼、驗收怎麼算 | [docs/mvp-spec.md](mvp-spec.md) |
| 每個詞是什麼意思 | [GLOSSARY.md](../GLOSSARY.md) |
| 為什麼選這些工具 | [docs/adr/](adr/) |
| 怎麼領任務、怎麼交作業 | [CONTRIBUTING.md](../CONTRIBUTING.md) |
| 議題怎麼管理 | [docs/agents/issue-tracker.md](agents/issue-tracker.md) |
| 已交付什麼、各 AI 功能怎麼做、驗證結果 | [docs/delivery.md](delivery.md) |
| 某個功能的實作細節（交接文件） | 見下表 |

### 交接文件

每個功能做完時留下的技術交接：運作方式、API、資料表、做過的取捨與之後怎麼擴充。改動這些功能前先讀對應的文件。

| 功能 | 交接文件 |
| --- | --- |
| #2 品牌問卷累點、點數台帳 | [mvp02-points-handoff.md](mvp02-points-handoff.md) |
| #3 商城與票券 | [mvp03-redemption-handoff.md](mvp03-redemption-handoff.md) |
| #5 折抵搜尋（關鍵字） | [mvp05-search-handoff.md](mvp05-search-handoff.md) |
| #6 AI 搜尋 | [mvp06-ai-search-handoff.md](mvp06-ai-search-handoff.md) |
| #7 搜尋比較 | [mvp07-search-comparison-handoff.md](mvp07-search-comparison-handoff.md) |
| #8 任務推薦 | [mvp08-recommendation-handoff.md](mvp08-recommendation-handoff.md) |
| #11 指定消費 | [mvp11-purchase-handoff.md](mvp11-purchase-handoff.md) |
| #1、#4、#9、#10 | 沒有獨立交接文件：#1、#10 見 [ADR 0002](adr/0002-campaign-lifecycle-and-review.md)、[ADR 0007](adr/0007-ai-campaign-draft-and-auto-publish.md)；#4 見 [ADR 0004](adr/0004-ticket-snapshots-and-redemption-idempotency.md)；#9 見 [docs/delivery.md](delivery.md) 的「AI 功能說明」 |
