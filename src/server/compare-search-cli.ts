import { mkdirSync, writeFileSync } from "node:fs";
import { aiProvidersFromEnv, loadLocalEnv } from "./ai/select";
import { renderComparisonReport, runSearchComparison } from "./comparison";

loadLocalEnv();
const dir = "docs/evidence/mvp-07";
const { searchIntent } = aiProvidersFromEnv(process.env);
// 接真實模型時每題間隔幾秒，避開免費方案每分鐘的請求上限
const delayMs = searchIntent ? Number(process.env.UUPON_AI_DELAY_MS ?? 5000) : 0;
const report = await runSearchComparison({ searchIntent, delayMs });
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/search-comparison.md`, renderComparisonReport(report));
writeFileSync(`${dir}/search-comparison.json`, `${JSON.stringify(report, null, 2)}\n`);
const { keyword, ai } = report.summary;
console.log(`搜尋比較完成（AI：${report.ai.provider}${report.ai.simulated ? "，模擬" : ""}）`);
console.log(`答案題第一筆合格：關鍵字 ${keyword.answer.pass}/${keyword.answer.total}，AI ${ai.answer.pass}/${ai.answer.total}`);
console.log(`無解題正確回報：關鍵字 ${keyword.none.pass}/${keyword.none.total}，AI ${ai.none.pass}/${ai.none.total}`);
console.log(`AI 無法理解 ${ai.notUnderstood} 題，AI 失敗 ${ai.aiFailed} 題。報告：${dir}/search-comparison.md`);
