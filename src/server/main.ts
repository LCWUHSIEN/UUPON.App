import { serve } from "@hono/node-server";
import { mkdirSync } from "node:fs";
import { aiProvidersFromEnv, loadLocalEnv } from "./ai/select";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";

loadLocalEnv();
const ai = aiProvidersFromEnv(process.env);
const file = process.env.UUPON_DB ?? "data/uupon.db";
if (file !== ":memory:") mkdirSync("data", { recursive: true });
const db = openDatabase(file);
const isEmpty = !db.prepare("SELECT 1 FROM brands LIMIT 1").get();
if (isEmpty) seedDemo(db);

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: createApp(db, undefined, ai).fetch, port }, () => {
  console.log(`UUPON API：http://localhost:${port}/api（資料庫 ${file}${isEmpty ? "，已建立示範資料" : ""}）`);
  console.log(`AI：${ai.searchIntent ? `Gemini（${ai.searchIntent.name}、${ai.surveySummary?.name}）` : "模擬 AI（只驗證操作流程）"}`);
});
