# ADR 0039｜活動圖片改用 Cloudflare Workers AI 的免費額度

已決定（2026-12-31，維護者決定），已接入模擬與 Cloudflare 供應商（#86），**真實圖片未驗收**。取代 [ADR 0036](0036-paid-key-for-image-generation-only.md) 用 Google 付費金鑰的部分。確認後，維護者的帳號不符合領取 Google AI Pro 每月額度的條件；繼續用 Gemini API 產生圖片就要自己付費。

## 決定

- **圖片改由 Cloudflare Workers AI 產生**，使用 Workers Free 方案，不綁付款方式。每天有 10,000 Neurons，用完會被擋下，不會扣款。
- **文字功能繼續用 Gemini 免費金鑰**（[ADR 0008](0008-gemini-free-tier-behind-env-switch.md) 不變），兩邊的金鑰與額度互不影響。
- **環境變數**：`CLOUDFLARE_ACCOUNT_ID` 與 `CLOUDFLARE_API_TOKEN`，只放在伺服器端。兩個都要有才會產生真實圖片。
- **優先試 `@cf/black-forest-labs/flux-2-klein-4b`**：可以指定寬高，才能直接產生 8:5 橫式。採用前要用原作者的授權文字確認可以商用，並實測品質；不符合就換模型並更新這份紀錄。
- **供應商可以替換**：透過介面接入，並附模擬版本，以後可以換回 Google 或其他服務。
- 一次產生一張、每個活動最多 3 張，以及沒有金鑰、額度用完或失敗時改用示意圖，都沿用 ADR 0036。

## 考慮過的選項

- **Gemini API 付費金鑰（原決定）**：品質可能較好，但要先儲值，而且每張都要付費。
- **只用手動上傳（#85）**：不用金鑰，可以把其他工具產生的圖片傳上來；但缺少需求明列的「由 AI 產生」，所以作為備案。

## 後果

- 維護者要申請 Cloudflare 帳號與金鑰，不需要設定 Google 帳單。
- 圖片品質與中文提示的效果還沒有實測。
- 免費額度與模型可能變動，以 [Cloudflare 官方說明](https://developers.cloudflare.com/workers-ai/platform/pricing/)為準。

## #86 授權與驗收

[原作者 Black Forest Labs 的模型表與 Licensing 段落](https://github.com/black-forest-labs/flux2#readme)明列「4B models are [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)」。第 2 條允許重製、改作及散布，第 3 條包含使用及銷售的專利授權，可商用。只選 4B，9B 的非商用授權不適用於此選擇。授權不保證輸出沒有第三方商標，選圖前須人工檢查。

暫以 4B 作為待驗模型。伺服器透過 Workers AI REST 送出活動名稱、文案與構圖要求，指定 1024 × 640。模擬模式使用三張既有的 960 × 600 示意圖。維護者完成設定後，仍須在線上展示主機確認服務回應、中文主題、尺寸、品質、無文字與商標及額度使用情形，再決定是否正式採用。

## 生成圖片的大小限制

手動上傳維持 1 MB（ADR 0013）。Cloudflare 回傳圖片時可能已使用額度，伺服器將解碼後不超過 4 MB 的生成圖原樣保存，避免因套用上傳限制而丟棄。1024 × 640 的 8 位元 RGBA 像素占 2,621,440 位元組，4 MB 可容納一般的 PNG 編碼開銷。每個活動最多 3 張，生成圖片合計最多 12 MB。超限會提示可能已使用額度，保留原圖與現有候選圖片，不自動重試。

## 只畫物品與場景，指令不為個別品牌撰寫

2027-01-01 在線上展示實測：咖啡主題的圖片合格；手工洗車主題畫出洗車人員，但人從前擋風玻璃的位置探出身子，不合格。4B 是小模型，容易弄錯人與物品的前後位置，所以改為只畫物品與場景，不畫人物。模型不保證照做，選圖前仍須人工檢查。

指令分三層：所有品牌共用的固定規則、品牌類別與品牌介紹、活動名稱與文案。品牌資料讀自管理端，新增品牌時不用改程式，也不寫「某個品牌用某段指令」的例外。代價是品牌介紹也會送到 Cloudflare。

## 先由 Gemini 寫英文畫面描述

2027-01-02 在線上展示實測：洗車主題連續被退回，錯誤代碼 3030。依[使用者回報](https://community.cloudflare.com/t/workers-ai-flux-2-klein-4b-possible-false-positive-output-rejection-3030/971056)，這是 Cloudflare 的內容檢查，正常主題也會誤判，而且[沒有設定可以關閉](https://github.com/cloudflare/developer-platform/issues/58)。咖啡主題則因「淺焙」畫得像茶。

所以先請 Gemini（`UUPON_AI_MODEL_FAST`）把品牌與活動資料寫成具體、中性的英文描述，Cloudflare 只收到描述，不收到中文原文。被 3030 擋下時換一個描述重試一次；最多一次，避免耗用額度。描述寫不出來時退回原始資料，不擋下產圖，原因記在系統問題。

代價是每次產圖多用一到兩次 Gemini 免費額度，並多等約 1 秒。這不能保證不再被誤擋，仍失敗時請直接上傳圖片。
