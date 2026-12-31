import { mkdirSync, writeFileSync } from "node:fs";
import { aiProvidersFromEnv, comparisonDelayMs, loadLocalEnv } from "./ai/select";
import { runSmartSearchQuestion, smartSearchQuestions, type SmartSearchRun } from "./smart-search-acceptance";

/** 智慧搜尋的真實模型驗收：npm run accept:smart-search。需要 UUPON_AI=gemini，每題間隔 UUPON_AI_DELAY_MS。 */
loadLocalEnv();
const provider = aiProvidersFromEnv(process.env).smartSearch;
if (!provider) throw new Error("驗收要用真實模型，請設定 UUPON_AI=gemini（模擬 AI 的結果不能當成品質證明）");
const delay = comparisonDelayMs(process.env.UUPON_AI_DELAY_MS);
const runs: SmartSearchRun[] = [];
for (const question of smartSearchQuestions) {
  if (runs.length > 0) await new Promise((done) => setTimeout(done, delay));
  const run = await runSmartSearchQuestion(question, provider);
  runs.push(run);
  console.log(`#${run.id} ${run.problems.length ? `未通過：${run.problems.join("；")}` : "通過"}（${run.seconds.toFixed(1)} 秒）`);
}
const passed = runs.filter((r) => r.problems.length === 0 && r.unchanged).length;
const unchanged = runs.every((r) => r.unchanged);
const lines = [
  "# 智慧搜尋：真實模型驗收結果", "",
  `模型：\`${provider.name}\`　通過 **${passed} / ${runs.length}** 題　資料${unchanged ? "沒有" : "**有**"}被異動`, "",
  "通過條件在執行前寫在 `src/server/smart-search-acceptance.ts`。情境：小安、0 點、展示時間 2026-12-20 10:00。每題只跑一次，模型每次的回答可能不同。", "",
  "| 題 | 問句 | 通過條件 | 結果 | AI 理解 | 找到的項目 | 秒 |", "| --- | --- | --- | --- | --- | --- | --- |",
  ...runs.map(({ id, result, problems, seconds }) => {
    const { ask, expected } = smartSearchQuestions.find((q) => q.id === id)!;
    const names = result ? [...result.tasks.map((t) => t.name), ...result.products.map((p) => p.title), ...result.brands.map((b) => b.name)].join("、") || "（沒有）" : "—";
    return `| ${id} | ${ask} | ${expected} | ${problems.length ? `✗ ${problems.join("；")}` : "✓"} | ${result ? `${result.ai.reading || "（看不出條件）"}${result.needsCalculation ? "；轉到兌換助理" : ""}` : "—"} | ${names} | ${seconds.toFixed(1)} |`;
  }), "",
];
const dir = "docs/evidence/smart-search";
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/acceptance.md`, lines.join("\n"));
console.log(`通過 ${passed}/${runs.length}。報告：${dir}/acceptance.md`);
