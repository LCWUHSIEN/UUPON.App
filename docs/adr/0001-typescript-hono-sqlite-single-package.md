# 前後端皆用 TypeScript 的單一套件：React + Vite、Hono、SQLite，不用 ORM

會員端與點鑽管理端共用活動、品牌、門市等資料與規則，因此前後端都用 TypeScript，放在同一個套件內（`src/web`、`src/server`、`src/shared`），共用 Zod schema、型別與**任務模板**定義。後端採 Hono（REST/JSON，路徑前綴 `/api`），資料存在單一 SQLite 檔案，以純 SQL 撰寫 migration，不引入 ORM。介面先自行撰寫少量 CSS，元件集中在 `src/web/ui/`，之後導入 Astryx 時只需替換這一層。

## Considered Options

- **PostgreSQL**：正式上線的預期選擇，但 MVP 展示與測試不想依賴外部服務。SQLite 已支援後續兌點需要的交易；換資料庫時只需改資料存取層，這也是不用 ORM 的前提。
- **npm workspaces（`apps/api`、`apps/web`、`packages/shared`）**：先前的分支採用兩個獨立套件，結果型別未能共用；單一套件設定最少。
- **Astryx 元件庫**：本輪不採用，等流程穩定後再優化介面。
