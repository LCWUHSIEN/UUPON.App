# ADR 0039｜活動圖片改用 Cloudflare Workers AI 的免費額度

已決定（2026-12-31，維護者決定），**尚未實作**（#86）。取代 [ADR 0036](0036-paid-key-for-image-generation-only.md) 用 Google 付費金鑰的部分。確認後，維護者的帳號不符合領取 Google AI Pro 每月額度的條件；繼續用 Gemini API 產生圖片就要自己付費。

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
