# AGENTS.md

> For AI coding agents (Claude Code, Codex, ChatGPT, etc.). The rules below are written in Traditional Chinese.
> 給人類看的版本是 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [docs/architecture.md](docs/architecture.md)。這份是同樣規則的精簡版，格式方便機器讀取。

## 先讀這些（依序）

1. [README.md](README.md)：怎麼啟動、怎麼測試。
2. [docs/architecture.md](docs/architecture.md)：專案分成哪幾層、哪些骨架不能動。
3. [GLOSSARY.md](GLOSSARY.md)：用語。程式、測試、介面文字都用這裡的名稱。
4. [docs/adr/](docs/adr/)：已做的架構決定和原因。
   要改畫面時，再讀 [DESIGN.md](DESIGN.md)：設計規範與交出去前的檢查。
5. 你要做的 GitHub 議題，以及 [docs/mvp-spec.md](docs/mvp-spec.md)。已交付的功能與各 AI 功能的做法見 [docs/delivery.md](docs/delivery.md)。

## 專案是什麼

UUPON 點數平台的 MVP：會員端 App 加點鑽管理端。點鑽人員建立、審核並發布活動，會員在首頁、活動或 U 問卷看到活動、累點、兌券、核銷。目前所有資料都是模擬資料。

## 目錄與引用方向

| 資料夾 | 放什麼 | 可以引用 |
| --- | --- | --- |
| `src/shared/` | 業務規則、型別、Zod schema（前後端共用，不依賴任何框架） | 只能引用 `src/shared/` 自己 |
| `src/server/` | Hono API、SQLite、migration、示範資料 | `src/shared/` |
| `src/web/ui/` | 介面元件、主題與樣式 | React、`react-router-dom`、`@astryxdesign/*`（只有這裡可以引用，[ADR 0009](docs/adr/0009-astryx-ui-layer.md)） |
| `src/web/admin/`、`src/web/member/` | 頁面（點鑽管理端、會員端） | `src/web/ui/`、`src/web/api.ts`、`src/shared/` |
| `e2e/` | Playwright 端到端測試 | 瀏覽器操作，不直接引用程式碼 |

引用方向只有兩條：**`web` → `shared`**、**`server` → `shared`**。`web` 和 `server` 不互相引用，`shared` 不引用任何人。

## 鐵則（MUST / MUST NOT）

**R1 業務規則只放 `src/shared/`。** 審核規則、活動狀態轉換、任務模板、營業時間判斷都在這裡。不要把規則複製到頁面或 API 路由裡。`web` 和 `server` 都呼叫 `shared`，兩邊的結果才會一致。

**R2 守住引用方向。** 見上表。型別檢查不一定會報錯，但 `npm run check:architecture` 會擋下來。

**R3 頁面只用 `src/web/ui/` 的元件。** 頁面檔案不可以寫 `style=`、`className=`，不可以直接用 `<input>`、`<select>`、`<textarea>`、`<button>`、`<label>`、`<fieldset>`。也不可以引用 `@astryxdesign/*`。需要的元件不存在，就去 `src/web/ui/index.tsx` 新增，再從頁面使用。（正在換成 Astryx，只換這一個資料夾；不要執行 `astryx init`，它會改寫這份文件。）

**R4 新增任務種類 = 在 `src/shared/templates.ts` 新增一筆模板。** 不可以在編輯器或審核規則裡寫 `if (templateId === "...")`。模板要自己描述專屬欄位（`fields`）、限制（`maxDays`、獎勵範圍）和檢查（`checkFields`）。

**R5 改資料庫只能新增 migration。** 在 `src/server/migrations/` 新增下一個編號的 `.sql` 檔，例如 `NNN_說明.sql`。已經合併的 migration 不可以修改。執行器以檔名記錄進度（[ADR 0005](docs/adr/0005-migration-runner-tracks-filenames.md)），所以編號晚到不會讓資料庫損壞。但請仍**依合併順序取號**，避免編號重複，也避免兩個互相依賴的 migration 在不同資料庫得到不同結果：合併前先 `git fetch`，把最新的 `main` 併進分支，確認目前最大的編號，必要時把自己的檔案改成下一個編號，再重跑測試。開工時先在議題留言登記暫定編號。

**R6 判斷「現在」一律用展示時間。** 活動開始了沒、結束了沒、門市營業中嗎，都用 `getDisplayTime()` 或 `displayDate()`（`src/server/settings.ts`）。不要在規則裡用 `new Date()` 或 `Date.now()`。只有活動紀錄的時間用 `wallClock()`。

**R7 API 輸入要驗證。** 用 Zod，schema 放 `src/shared/schemas.ts`。錯誤用 `HttpError`（`src/server/errors.ts`）丟出。

**R8 用語照 `GLOSSARY.md`。** 例如寫「版位」不寫「首頁版位」，「核准並發布」是一個動作，不要拆成「核准」和「發布」兩步。

**R9 改行為就要有測試，先寫會失敗的測試。** 測試只放在三個位置，不要測內部細節：
- 規則單元測試：`src/shared/*.test.ts`。
- API 整合測試：`src/server/app.test.ts`，用 `app.request()`，資料庫用 `:memory:`。
- 端到端測試：`e2e/`。

**R10 祕密與產出檔不進版控。** 不要提交 `data/`、`.env`、`node_modules/`、`dist/`、`test-results/`。API 金鑰只放伺服器端的環境變數，不寫進程式碼，也不送到瀏覽器。

**R11 AI 功能：AI 只負責理解與生成**（[ADR 0006](docs/adr/0006-ai-providers-behind-interfaces-with-mock-first.md)）。 資格、點數、核銷由規則決定，不由模型決定。模型供應商要能替換（透過介面接入）。AI 失敗時要有退路（搜尋退回關鍵字、推薦失敗顯示一般任務清單、摘要失敗仍可看原文、草稿失敗保留輸入）。模擬的 AI 輸出必須標明「只驗證操作流程」。

**R12 點數與票券：** 扣點和建票要在同一個資料庫交易（`db.transaction`）裡完成。每張票券只能核銷一次。發點要檢查單次領取、名額和預算上限。所有點數與票券的異動都要留紀錄。

## 完成的定義

交出去之前，先 `git fetch`，再跑下面這個指令，要全部通過，並且在 PR 或議題留言裡貼出結果。它依序執行 typecheck、骨架規則檢查（R2、R3、R4、R6）、migration 檢查（R5，和 `origin/main` 比較）、test、build、e2e。CI 在每個 PR 跑同樣的步驟。

```bash
npm run check
```

自動檢查是文字比對，抓不到 R1、R8 這類需要判斷的違規，仍要自己注意。不可以為了通過而把例外加進 `scripts/check-architecture.mjs` 的 `allowed` 清單；需要例外時先停下來問人。

畫面有變、要更新驗收截圖時，用 `npm run e2e:evidence`（寫進 `docs/evidence/`）。一般的 `npm run e2e` 截圖只寫到 `test-results/evidence/`，不會改到已提交的截圖。

另外：用到的新用語已加進 `GLOSSARY.md`；做了難以回頭、容易讓人疑惑的決定，要新增 ADR（見 [docs/architecture.md](docs/architecture.md) 的「什麼時候要寫 ADR」）。

## 遇到這些情況，先停下來問人

- 要修改或繞過上面的鐵則。
- 議題的驗收條件和 `docs/mvp-spec.md` 互相矛盾。
- 要新增相依套件、換掉框架，或改變資料夾結構。
- 要改已經合併的 migration。
- 需要 API 金鑰、帳號或你拿不到的外部資料。

## 指令

```bash
npm install        # 安裝（Node.js 22 或 24；版本太新會被擋下，better-sqlite3 也裝不起來）
npm run seed       # 重建示範資料（會清空 data/uupon.db 的內容）
npm run dev        # 會員端 http://127.0.0.1:5173/ ，管理端 /admin ，API http://localhost:8787/api
npm run typecheck  # 型別檢查
npm test           # 規則與 API 測試（Vitest）
npm run e2e        # 端到端測試（Playwright），截圖存到 test-results/evidence/
npm run e2e:evidence  # 同上，但把截圖更新到 docs/evidence/（畫面有變時才用）
npm run theme:build   # 改了 src/web/ui/theme/uuponTheme.ts 後，重新產生主題檔並一起提交
npm run check      # 交出去前的完整檢查（CI 跑同樣的步驟）
```
