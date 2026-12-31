# UUPON.App

UUPON 新一代點數平台 MVP。規格見 [docs/mvp-spec.md](docs/mvp-spec.md)，用語見 [GLOSSARY.md](GLOSSARY.md)，架構決策見 [docs/adr/](docs/adr/)。

## 新成員從這裡開始

| 你是… | 先看 |
| --- | --- |
| 要一起寫程式的人 | [CONTRIBUTING.md](CONTRIBUTING.md)（怎麼領任務、怎麼交作業）和 [docs/architecture.md](docs/architecture.md)（專案長什麼樣子、哪些骨架不能動） |
| AI 寫程式工具（Claude Code、ChatGPT 等） | [AGENTS.md](AGENTS.md) |
| 要改畫面的人 | [DESIGN.md](DESIGN.md)（設計規範：顏色、字級、間距、元件怎麼選） |
| 想了解產品要做什麼 | [docs/mvp-spec.md](docs/mvp-spec.md) 和 [GLOSSARY.md](GLOSSARY.md) |
| 企業評估者、想看交付成果 | [docs/delivery.md](docs/delivery.md)（主要入口、首版範圍、咖啡品牌主線、AI 說明與驗證結果） |

## 啟動

需要 Node.js 22 或 24（專案用 22 測試；更新的版本裝不起資料庫套件 `better-sqlite3`，`npm install` 會直接擋下）。Windows、macOS、Linux 都可以跑 `npm run check`。

Windows 也可以不打指令：雙擊專案資料夾裡的 `demo-start.cmd`，會自動安裝套件、第一次建立示範資料並開啟會員端。要清空資料從頭來，雙擊 `demo-reset.cmd`。PowerShell 不允許執行指令碼的電腦也能用；電腦上的 Node.js 不是 22 或 24 版時，會自動下載免安裝版 Node.js 22 到專案的 `.tools` 資料夾使用，不需要系統管理員權限，也不改動電腦上原本的 Node.js。

```bash
npm install
npm run seed   # 重建示範資料（data/uupon.db）
npm run dev    # 會員端 http://127.0.0.1:5173/ ，點鑽管理端 http://127.0.0.1:5173/admin
```

### 用手機試用

手機和電腦連同一個 Wi-Fi，在電腦執行 `npm run dev:phone`（Windows 可雙擊 `demo-phone.cmd`），再用手機瀏覽器開啟畫面上 `Network` 後面的網址，例如 `http://192.168.1.23:5173/`。防火牆詢問時請允許「私人網路」。

這時同一個 Wi-Fi 的人都能打開會員端和管理端，會員端不需要登入，管理端的示範密碼也很好猜，請只在信任的網路使用，用完就關閉。

API 在 `http://localhost:8787/api`，開發時由 Vite 轉送 `/api/`。所有資料皆為模擬資料。

### 放到線上展示（Render 免費版）

不必開電腦，電腦和手機都能用同一個網址開啟（[ADR 0014](docs/adr/0014-online-demo-single-service-with-shared-password.md)）。設定寫在 [render.yaml](render.yaml)：

1. 到 [Render](https://render.com) 用 GitHub 帳號註冊，並允許它讀取這個專案。
2. 選 **New → Blueprint**，選擇這個專案。
3. 直接建立，不必填密碼。
4. 完成後開啟 Render 給的網址；管理端在網址後面加 `/admin`。

**預設不需要密碼**，任何有網址的人都能開啟會員端；管理端要登入，但示範密碼很好猜，不算保護，請不要放真實資料。需要保護時，在 Render 的 **Environment** 加上 `UUPON_SITE_PASSWORD`（至少 12 個字）；要取消就刪除這個變數，再重新部署。設了密碼後，LINE 等 App 內建的瀏覽器可能不會跳出密碼視窗，直接點連結會顯示 `Unauthorized`，要改用 Chrome 或 Safari 開啟。

之後 `main` 更新且 CI 通過，網站會自動更新。閒置 15 分鐘會休眠，再開約等 1 分鐘；每次休眠或更新後，資料都會回到示範狀態。所有人共用同一個示範會員。

在自己的電腦試跑：執行 `npm run build` 和 `npm start`，網址是 `http://localhost:8787/`。

**展示時間**在點鑽管理端右上角的「帳號」設定（平常收合，點開才看得到，只有管理者能改），平台以它判斷活動期間與門市營業狀態；示範資料預設為 2026-12-20 10:00。管理端要登入，示範帳號與密碼見[交付說明](docs/delivery.md#管理端的帳號與角色)。

**線上展示使用真實 AI**：在 Render 的 **Environment** 加上 `GEMINI_API_KEY`（在 [Google AI Studio](https://aistudio.google.com/apikey) 建立，不要啟用帳單），其他設定已寫在 `render.yaml`。沒有金鑰時新版本無法啟動。任何有網址的人都會用到同一份免費額度；用完時 AI 功能會退回一般流程，不會扣款。

### 接上真實 AI（Gemini，選用）

預設五項 AI 功能（兌換助理、智慧搜尋、AI 搜尋、問卷摘要、活動方案）都用模擬 AI，不需要金鑰。要改接 Gemini API 免費方案（[ADR 0008](docs/adr/0008-gemini-free-tier-behind-env-switch.md)），在專案根目錄建立 `.env`（不進版控），四個變數都要填，伺服器啟動時會自動讀取：

```bash
UUPON_AI=gemini
GEMINI_API_KEY=在 Google AI Studio 建立的金鑰（不要啟用帳單）
UUPON_AI_MODEL_FAST=gemini-3.1-flash-lite
UUPON_AI_MODEL_SMART=gemini-3.5-flash-lite
```

在雲端環境，金鑰存成環境的網路密鑰（主機 `generativelanguage.googleapis.com`、標頭 `x-goog-api-key`），`GEMINI_API_KEY` 填任意假值，並加上 `NODE_USE_ENV_PROXY=1` 讓 Node 經過代理連線。測試與 CI 一律用模擬 AI。兩個模型名稱是 2026-12-22 實測選定的（見 ADR 0008），換模型只要改這兩行。

### 活動圖片（Cloudflare Workers AI，選用）

圖片與 Gemini 文字功能分開設定。只在伺服器環境設定，變更後重新啟動。請勿提交憑證或貼到議題與紀錄。

- 設定 `UUPON_IMAGES=mock` 可用示意圖驗證操作流程。即使已設定 Cloudflare，也不會呼叫真實模型。
- 要產生真實圖片，請移除模擬設定，並由維護者設定 `CLOUDFLARE_ACCOUNT_ID`（帳戶 ID）及 `CLOUDFLARE_API_TOKEN`（具 Workers AI 權限的 API 權杖）。
- 缺少任一設定仍可啟動、上傳圖片及發布活動。產生失敗時，可到管理端「系統問題」查看「活動圖片」的原因與處理建議。詳見 [ADR 0039](docs/adr/0039-cloudflare-free-tier-for-images.md)。

## 測試

```bash
npm run check     # 交出去前的完整檢查：型別、骨架規則、migration、測試、建置、端到端（CI 跑同樣的步驟）
npm test          # 審核規則、活動狀態與 API 整合測試（Vitest）
npm run typecheck
npm run e2e       # 端到端測試（Playwright），截圖存到 test-results/evidence/
npm run e2e:evidence    # 畫面有變時用：把截圖更新到 docs/evidence/
npm run compare:search  # 搜尋比較（#7）：關鍵字與 AI 搜尋實測，報告存到 docs/evidence/mvp-07/
npm run accept:assistant  # 兌換助理驗收：15 題各跑 3 輪，需要接上 Gemini，約 15 分鐘，報告存到 docs/evidence/assistant/
npm run accept:smart-search  # 智慧搜尋驗收：12 題，需要接上 Gemini，約 2 分鐘，報告存到 docs/evidence/smart-search/
```
