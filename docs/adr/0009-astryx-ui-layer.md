# ADR 0009｜介面改用 Astryx，只換 `src/web/ui/` 這一層

已採用（2026-12-22，維護者同意新增套件）。[ADR 0001](0001-typescript-hono-sqlite-single-package.md) 先自寫少量 CSS，並把元件集中在 `src/web/ui/`，等流程穩定後再導入 Astryx。流程已穩定，現在開始替換。

## 決定

- **套件**：`@astryxdesign/core`、`@astryxdesign/theme-neutral`、`@stylexjs/stylex`，開發用 `@astryxdesign/cli`。版本鎖定，不用 `^`；四個 Astryx 相關套件一起升級。
- **引用範圍**：只有 `src/web/ui/` 可以引用 `@astryxdesign/*`。頁面仍然只用 `src/web/ui/` 的元件（`AGENTS.md` R3）。
- **主題**：原始檔是 `src/web/ui/theme/uuponTheme.ts`，用 `npm run theme:build` 產生同資料夾的 `uupon.*`，兩者一起提交。升級 Astryx 後也要重新產生。只做淺色。
- **配色**：管理端見 [ADR 0012](0012-brand-palette-and-card-images.md)，會員端見 [ADR 0022](0022-member-green-palette-distinct-from-native-app.md)。焦點框、連結與輸入框邊線用深色，不用主色。
- **觸控尺寸依 `pointer: coarse` 判斷**，不依螢幕寬度。
- **最低支援 iOS 17**：Astryx 正式支援的下限是 Safari 17。需要 CSS anchor positioning（Safari 26）才能準確定位的元件，例如 Selector 與日期彈出視窗，不使用；選單與日期用原生元素。
- **不執行 `astryx init`**：它會改寫 `AGENTS.md`。

## 後果

- 下載量增加：JS（gzip）由 99 kB 變成 330 kB，CSS 由 1.5 kB 變成 58 kB。點鑽管理端已改成進入 `/admin` 才載入，但只省下約 6 kB（gzip）：大宗是 React 與 Astryx 每個按鈕都會用到的底層程式（主題、動畫、手勢）。
- 數字欄位保留原生元素：NumberInput 要離開欄位才更新數值（「預算估算」不會邊打邊變），也多一個空的 `role="alert"`。
- Astryx 按鈕內含空的 `role="status"`，端到端測試找成功訊息時，要用含指定文字的 `status`。
- `ui.css` 只留 Astryx 沒有提供、或需要調整的樣式，數值取自同一組主題 token。
