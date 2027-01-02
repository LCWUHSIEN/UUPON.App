# 貢獻流程

歡迎一起做！這份文件告訴你：怎麼準備環境、怎麼領任務、怎麼交作業。

先記住一句話：**一張議題，一條分支，一份作業，經過檢查才合併。**

給 AI 工具看的規則在 [AGENTS.md](AGENTS.md)。

## 0. 第一次來，先看這三樣

1. [docs/architecture.md](docs/architecture.md)：專案長什麼樣子，哪些地方不能亂動。**最重要，一定要看。**
2. [GLOSSARY.md](GLOSSARY.md)：每個詞的意思。
3. [docs/mvp-spec.md](docs/mvp-spec.md)：我們要做什麼。

## 1. 準備環境（只要做一次）

需要：

- **Node.js 22 或 24**：到 nodejs.org 下載。不要裝更新的版本，資料庫套件 `better-sqlite3` 還不支援，`npm install` 會直接擋下。用 nvm 的話，專案裡的 `.nvmrc` 會指定 22。
- **Git**。

```bash
git clone https://github.com/LCWUHSIEN/UUPON.App.git
cd UUPON.App
npm install
npm run seed
npm run dev
```

打開瀏覽器：

- 會員端：http://127.0.0.1:5173/
- 點鑽管理端：http://127.0.0.1:5173/admin

看得到畫面就成功了。按 `Ctrl + C` 可以關掉。

### 遇到問題？

| 問題 | 試試看 |
| --- | --- |
| `npm install` 說 `Not compatible with your version of node`（`notsup`），或 Windows 上說找不到 Visual Studio（`better-sqlite3` 編譯失敗） | 多半是 Node.js 版本太新，`better-sqlite3` 沒有現成的安裝檔才改成自己編譯。換成 Node.js 22 或 24，刪掉 `node_modules` 再 `npm install`。如果版本已對，仍出現找不到 Visual Studio，可以改用 `npm install --ignore-scripts`：`better-sqlite3` 13 版已附 Windows、macOS、Linux 的現成檔案，跳過編譯也能用（`demo-start.cmd` 就是這樣安裝） |
| 畫面空白、API 連不上 | 確認 `npm run dev` 還開著，而且沒有紅色錯誤 |
| 示範資料被我弄亂了 | 先關掉，再跑 `npm run seed`（會清空資料並重建） |
| 說連接埠被占用 | 有別的程式在用 5173 或 8787，先關掉它 |

## 2. 領任務

任務就是 GitHub 上的**議題**（Issue），標題像 `[MVP 02] 完成品牌問卷並累點`。

1. 到議題列表，挑一張**還沒有人負責**的。
2. 看議題的「**被誰擋住**」（Blocked by）。擋住它的議題都**關閉了**，才可以開始。還沒關閉就先別碰，因為前面的功能還沒做好，你會做到一半卡住。
3. 把議題**指派給自己**，讓別人知道你在做。
4. 讀完議題的「驗收條件」。每一條都是一個勾勾，全部打勾才算完成。

議題之間誰擋住誰，以議題頁面上的「Blocked by」為準。沒有互相擋住的議題，可以分給不同的人同時做。

有疑問，或發現議題和規格對不起來：**先在議題裡留言問**，不要自己猜。

## 3. 開分支

不要直接在 `main` 上改。每張議題開自己的分支，名字用「議題編號 + 英文短名」：

```bash
git checkout main
git pull
git checkout -b issue-2-survey-points
```

## 4. 動手做

**一小步一小步做，每一小步都先寫測試。** 流程叫 TDD（測試驅動開發），像寫考卷前先看答案要考什麼：

1. **先寫一個會失敗的測試**，描述「我要它做到什麼」。
2. **跑測試，確認它真的失敗了。**
3. **寫剛好夠讓它通過的程式。**
4. 跑測試，變綠色。重複，做下一小步。

測試放的地方只有三個，不要自己新增其他位置：

| 測什麼 | 放哪裡 | 怎麼測 |
| --- | --- | --- |
| 規則（能不能通過、狀態怎麼變） | `src/shared/*.test.ts` | 直接呼叫函式 |
| API（從頭到尾的流程） | `src/server/app.test.ts` | 用 `app.request()`，資料庫用 `:memory:` |
| 使用者真的會做的事 | `e2e/` | Playwright 開瀏覽器操作 |

寫的時候，隨時對照 [架構說明](docs/architecture.md) 的「不能亂動的骨架」。常見的錯：

- 把規則寫在畫面裡。→ 搬到 `src/shared/`。
- 在畫面裡寫 `style=` 或用 `<input>`。→ 用 `src/web/ui/` 的元件。
- 修改舊的 migration。→ 新增一個新編號的檔案。

### 同時有好幾個人改資料表時：migration 編號

資料表的修改檔放在 `src/server/migrations/`，檔名開頭是編號（`001`、`002`……）。系統會**記錄每個檔名有沒有執行過**，啟動時把沒執行過的檔案依檔名順序補跑（原因見 [ADR 0005](docs/adr/0005-migration-runner-tracks-filenames.md)）。所以編號晚到不會弄壞資料庫，但還是請照**合併進 `main` 的順序**取號，不要照誰先喊要用哪個號碼：

- 避免兩個人用到同一個編號。
- 兩個 migration 如果改同一張表、又互相依賴，亂序合併後，新資料庫和舊資料庫的結果可能不一樣。
- 開工時，先在議題留言登記一個暫定編號，讓大家知道你要改資料表。
- **合併前一定要做**：`git fetch`，把最新的 `main` 併進自己的分支，看目前最大的編號。如果前面已經有別人合併了，就把你的檔案改成下一個編號，再跑一次 `npm run check`（它的 migration 檢查會發現重複的編號）。
- 編號改動之後，你本機的 `data/*.db` 可能會對不上。直接刪掉，再執行 `npm run seed`。資料都是模擬的，不會有損失。

## 5. 交作業之前，自己檢查

這一個指令要通過（它會依序跑型別檢查、骨架規則檢查、migration 檢查、測試、建置和端到端測試，詳細見[架構說明第 6 節](docs/architecture.md#6-怎麼知道自己沒弄壞東西)）：

```bash
git fetch
npm run check
```

再看一次這張清單：

- [ ] 議題的每一條驗收條件，我都做到了。
- [ ] 我新增的功能，都有對應的測試。
- [ ] 我沒有動到「不能亂動的骨架」。如果非動不可，我已經在議題裡討論過，而且寫了 ADR。
- [ ] 我用的詞，都和 `GLOSSARY.md` 一樣。新詞已經加進去了。
- [ ] 我沒有提交 `data/`、`.env`、`node_modules/`、`dist/`、`test-results/`，也沒有把密碼或金鑰寫進程式。
- [ ] 如果畫面有變，我用 `npm run e2e:evidence` 更新了 `docs/evidence/` 的截圖。（平常的 `npm run e2e` 不會改到它。）

## 6. 提交與送出

提交訊息第一行寫清楚做了什麼，第二段寫為什麼。例如：

```
Add survey task submission and point grant for #2

Members who pass the review rules receive points once per campaign.
Quota and budget stop the grant when they run out.
```

然後推上去，開一個 **Pull Request（PR）**，請別人檢查：

```bash
git push -u origin issue-2-survey-points
```

PR 的說明請寫：

1. **做了什麼**，用議題編號，例如「#2」。
2. **怎麼驗證的**：貼上 `npm run check` 的結果，加上截圖。GitHub 也會自動跑一次（CI），要是綠色勾勾。
3. **有什麼限制或沒做的**。誠實寫，比假裝完美好。

**議題不要自己關。** 等維護者看過、驗收完成，才由維護者關閉。

## 7. 當檢查的人

別人的 PR 需要你幫忙看時，從這幾件事看起：

1. 驗收條件有沒有都做到？
2. CI 是不是綠色勾勾？引用方向、畫面樣式、改舊 migration、`new Date()` 這些骨架規則已經會自動檢查。你要特別看自動檢查**抓不到**的：規則有沒有被複製到頁面或 API 裡、用語有沒有照 `GLOSSARY.md`、`scripts/check-architecture.mjs` 的 `allowed` 例外清單有沒有被加東西。
3. 測試有沒有測到真正重要的行為，而不是只測程式內部怎麼寫。
4. 有沒有誤放祕密或不該提交的檔案。
5. 自己拉下來跑一次 `npm run check`。

## 8. 不要做的事

- 不要直接推到 `main`。
- 不要用 `git push --force` 改寫別人的紀錄。
- 不要為了讓測試通過，就把測試刪掉、跳過或改弱。測試壞了，是在告訴你程式有問題。
- 不要提交密碼、金鑰、真實會員資料。目前全部都用假資料。
- 不要順手改一堆和議題無關的東西。想改的另外開議題。

## 9. 還沒設好的事（誠實說明）

- GitHub 上的自動測試（CI）會在每個 PR 跑 `npm run check` 的各個步驟。合併後不會再跑端到端測試，所以合併前如果 `main` 有更新，先把它併進分支，等檢查重新通過。它還沒有被設成「沒過就不能合併」，所以看到紅色叉叉請先修好再請人審查。
- 骨架規則檢查是文字比對，抓不到所有違規（例如把規則複製到頁面裡、用語不一致），審查時還是要看。

這些之後會補上。補上之前，大家互相提醒。
