import { imagesFromEnv } from "./ai/image";
import { serve } from "@hono/node-server";
import { mkdirSync } from "node:fs";
import { aiProvidersFromEnv, loadLocalEnv } from "./ai/select";
import { ensureDemoAccounts } from "./accounts";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";
import { createSite, sitePasswordFromEnv } from "./site";

loadLocalEnv();
// --site：線上展示，由同一個網址提供畫面與 API（npm start）
const isSite = process.argv.includes("--site");
const sitePassword = isSite ? sitePasswordFromEnv(process.env) : null;
const ai = aiProvidersFromEnv(process.env);
const file = process.env.UUPON_DB ?? "data/uupon.db";
if (file !== ":memory:") mkdirSync("data", { recursive: true });
const db = openDatabase(file);
const isEmpty = !db.prepare("SELECT 1 FROM brands LIMIT 1").get();
if (isEmpty) seedDemo(db);
else ensureDemoAccounts(db);

const port = Number(process.env.PORT ?? 8787);
const api = createApp(db, undefined, { ...ai, images: imagesFromEnv(process.env) });
const app = isSite ? createSite(api, { dist: "dist", password: sitePassword }) : api;
serve({ fetch: app.fetch, port }, () => {
  if (isSite) console.log(`UUPON 線上展示：連接埠 ${port}（${sitePassword === null ? "不需要共用密碼；管理端以示範帳號登入" : "需要共用密碼"}）`);
  console.log(`UUPON API：http://localhost:${port}/api（資料庫 ${file}${isEmpty ? "，已建立示範資料" : ""}）`);
  console.log(`AI：${ai.searchIntent ? `Gemini（${ai.searchIntent.name}、${ai.surveySummary?.name}）` : "模擬 AI（只驗證操作流程）"}`);
});
