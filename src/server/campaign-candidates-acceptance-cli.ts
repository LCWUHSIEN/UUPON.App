import { mkdirSync, writeFileSync } from "node:fs";
import { copyLength } from "../shared/campaign";
import { aiProvidersFromEnv, comparisonDelayMs, loadLocalEnv } from "./ai/select";
import { candidatesQuestions, runCandidatesQuestion, type CandidatesRun } from "./campaign-candidates-acceptance";

/** 活動方案的真實模型驗收：npm run accept:candidates [輪數] [題號…]。需要 UUPON_AI=gemini，每題間隔 UUPON_AI_DELAY_MS。 */
loadLocalEnv();
const provider = aiProvidersFromEnv(process.env).campaignCandidates;
if (!provider) throw new Error("驗收要用真實模型，請設定 UUPON_AI=gemini（模擬 AI 的結果不能當成品質證明）");
const delay = comparisonDelayMs(process.env.UUPON_AI_DELAY_MS);
const [rounds = 3, ...ids] = process.argv.slice(2).map(Number);
const questions = candidatesQuestions.filter((q) => ids.length === 0 || ids.includes(q.id));
const runs: (CandidatesRun & { round: number })[] = [];
for (let round = 1; round <= rounds; round++) {
  for (const question of questions) {
    if (runs.length > 0) await new Promise((done) => setTimeout(done, delay));
    const run = await runCandidatesQuestion(question, provider);
    runs.push({ ...run, round });
    console.log(`第 ${round} 輪 #${run.id} ${run.problems.length ? `未通過：${run.problems.join("；")}` : "通過"}（${run.seconds.toFixed(1)} 秒，呼叫 ${run.calls} 次）`);
  }
}
const runsOf = (id: number) => runs.filter((r) => r.id === id);
const passed = questions.filter((q) => runsOf(q.id).every((r) => r.problems.length === 0)).length;
const seconds = runs.map((r) => r.seconds);
const corrected = runs.filter((r) => r.calls > (r.replacement ? 2 : 1)).length;
const lines = [
  "# 活動方案：真實模型驗收結果", "",
  `模型：\`${provider.name}\`　輪數：${rounds}　通過 **${passed} / ${questions.length}** 題（每一輪都符合才算通過）`, "",
  `產生 3 個方案平均 ${(seconds.reduce((a, b) => a + b, 0) / seconds.length).toFixed(1)} 秒、最長 ${Math.max(...seconds).toFixed(1)} 秒；${runs.length} 次執行中有 ${corrected} 次由規則檢查請 AI 修正。`, "",
  "通過條件在執行前寫在 `src/server/campaign-candidates-acceptance.ts`。每題都檢查：3 個方案不同、字數、點數、審核規則、預算、不編造優惠與名額、選中前不寫入活動、建立後停在待審核。文案吸不吸引人要由人判讀。", "",
  "| 題 | 情境 | 通過條件 | 通過輪數 |", "| --- | --- | --- | --- |",
  ...questions.map((q) => `| ${q.id} | ${q.title} | ${q.expected} | ${runsOf(q.id).filter((r) => r.problems.length === 0).length} / ${rounds} |`), "",
  ...questions.flatMap((q) => [
    `## ${q.id}（${q.title}）`, "", `關鍵字：${q.brief.keywords}${q.brief.constraints ? `　限制：${q.brief.constraints}` : ""}`, "",
    ...runsOf(q.id).flatMap((r) => [
      `**第 ${r.round} 輪 ${r.problems.length ? `✗ ${r.problems.join("；")}` : "✓"}**`, "",
      ...[...r.candidates, ...(r.replacement ? [r.replacement] : [])].map((c, i) =>
        `- ${i === 3 ? "換成的新版本：" : ""}【${c.angle}】${c.name}：${c.copy.replaceAll("\n", " ")}（${copyLength(c.copy)} 字、${c.reward} 點、名額 ${c.quota}）`), "",
    ]),
  ]),
];
const dir = process.env.UUPON_ACCEPTANCE_DIR || "docs/evidence/campaign-candidates";
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/acceptance-candidates.md`, lines.join("\n"));
console.log(`通過 ${passed}/${questions.length}。報告：${dir}/acceptance-candidates.md`);
