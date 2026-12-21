# 議題追蹤器

本專案使用 `LCWUHSIEN/UUPON.App` 的 GitHub Issues。使用 `gh` 操作，並指定 `--repo LCWUHSIEN/UUPON.App` 或完整 API 路徑，確保議題發布到正確的儲存庫。

## 建單與閱讀

- 使用 `gh issue view <number> --json number,title,body,labels,comments` 讀取議題。使用 `gh issue list` 並依狀態或標籤篩選。
- 發布規格或任務時，以 `gh issue create --title <title> --body-file <file>` 建單，每個任務各建一張。`to-tickets` 依前置任務順序建單，並套用 `ready-for-agent`。標籤的定義請參閱 `triage-labels.md`。
- 若來源是既有父議題，使用 GitHub 子議題關係。CLI 支援時可用 `gh issue create --parent <parent>` 或 `gh issue edit <parent> --add-sub-issue <child>`。較舊版本可呼叫 GitHub 的 `sub_issues` API。若子議題不可用，在子議題內記錄 `Part of #<parent>`。

## 只能用 `gh api` 的環境

有些環境（例如雲端代理）不允許 `gh issue`、`gh pr`，只允許 `gh api`（REST）。對應寫法：

| 要做的事 | `gh api` 寫法 |
| --- | --- |
| 讀議題 | `gh api repos/LCWUHSIEN/UUPON.App/issues/<n> --jq '.title, .body'` |
| 讀議題留言 | `gh api repos/LCWUHSIEN/UUPON.App/issues/<n>/comments --jq '.[].body'` |
| 列出未結案議題（不含 PR） | `gh api "repos/LCWUHSIEN/UUPON.App/issues?state=open&per_page=100" --jq '.[] \| select(.pull_request \| not) \| "#\(.number) \(.title)"'` |
| 建議題 | `gh api repos/LCWUHSIEN/UUPON.App/issues -f title=<title> -F body=@<file>` |
| 留言 | `gh api repos/LCWUHSIEN/UUPON.App/issues/<n>/comments -F body=@<file>` |
| 指派 | `gh api repos/LCWUHSIEN/UUPON.App/issues/<n>/assignees -f "assignees[]=<login>"` |
| 結案 | `gh api -X PATCH repos/LCWUHSIEN/UUPON.App/issues/<n> -f state=closed -f state_reason=completed` |
| 開 PR | `gh api repos/LCWUHSIEN/UUPON.App/pulls -f title=<title> -f head=<branch> -f base=main -F body=@<file>` |
| 看 PR 的 CI 結果 | `gh api repos/LCWUHSIEN/UUPON.App/commits/<sha>/check-runs --jq '.check_runs[] \| "\(.name) \(.conclusion)"'` |

`-F body=@<file>` 從檔案讀正文，避免中文與換行在指令列被拆開。剛結案的議題，列表 API 可能還會短暫列出，用單一議題的 API 確認狀態。

## 前置依賴

- 優先使用 GitHub 原生的 Blocked by 關係。CLI 支援時可用 `gh issue create --blocked-by <n>,<n>` 或 `gh issue edit <child> --add-blocked-by <blocker>`。
- 較舊 CLI 可對 `repos/LCWUHSIEN/UUPON.App/issues/<child>/dependencies/blocked_by` 送出 `POST`，參數 `issue_id` 使用前置議題的資料庫 ID。可用 `gh api repos/LCWUHSIEN/UUPON.App/issues/<blocker> --jq .id` 取得資料庫 ID。
- 若 GitHub 原生關係不可用，在議題正文記錄 `Blocked by: #<n>, #<n>`。所有前置議題結案後，任務才可開始。

## 分流

**PRs as a request surface: no.** 分流以議題為入口。處理完成時，先記錄結果與證據，再關閉議題。

## Wayfinder

使用 `wayfinder:map` 標籤識別主議題，用子議題追蹤任務並標示類型。依主議題順序選擇尚未指派且已無未結案前置依賴的子議題，指派給自己後開始。完成時在子議題留下結果，並在主議題補上對應的決策連結。
