import { mkdirSync, writeFileSync } from "node:fs";
import type { AiFailureReason } from "../shared/system-issues";
import { geminiFailureReason, geminiJsonModel } from "./ai/gemini";
import { aiProvidersFromEnv, comparisonDelayMs, loadLocalEnv } from "./ai/select";
import { acceptanceQuestions, requirementQuestions, runAcceptanceQuestion, scoreAcceptance, type AcceptanceRun } from "./assistant-acceptance";

/**
 * 兌換助理的真實模型驗收：npm run accept:assistant [輪數] [題號…]
 * 需求方的六點（#84）：npm run accept:assistant [輪數] needs，報告另存 acceptance-requirements.md
 * 需要 UUPON_AI=gemini。每次呼叫 AI 間隔 UUPON_AI_DELAY_MS，避開每分鐘的免費額度。
 */
loadLocalEnv();
/** 每次送出請求的模型、秒數與失敗原因，用來找出時間花在哪裡 */
const attempts: { model: string; seconds: number; failed: AiFailureReason | null }[] = [];
const provider = aiProvidersFromEnv(process.env, (key) => {
  const model = geminiJsonModel(key);
  return { async generate(request) {
    const start = performance.now();
    let failed: AiFailureReason | null = null;
    try {
      return await model.generate(request);
    } catch (error) {
      failed = geminiFailureReason(error);
      throw error;
    } finally {
      attempts.push({ model: request.model, seconds: (performance.now() - start) / 1000, failed });
    }
  } };
}).assistant;
if (!provider) throw new Error("驗收要用真實模型，請設定 UUPON_AI=gemini（模擬 AI 只能回答範例提問）");
const [rounds = "3", ...args] = process.argv.slice(2);
const needs = args.includes("needs");
const only = args.filter((a) => a !== "needs");
const questions = needs ? requirementQuestions : acceptanceQuestions;
const delay = comparisonDelayMs(process.env.UUPON_AI_DELAY_MS);
let calls = 0;
let nextAt = 0;
const pause = async () => {
  const wait = nextAt - performance.now();
  nextAt = performance.now() + Math.max(0, wait) + delay;
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  calls++;
};

const runs: AcceptanceRun[] = [];
for (let round = 1; round <= Number(rounds); round++) {
  for (const question of questions.filter((q) => only.length === 0 || only.includes(q.id))) {
    const before = attempts.length;
    const run = await runAcceptanceQuestion(question, round, provider, pause);
    runs.push(run);
    const problems = run.turns.flatMap((t) => t.problems);
    console.log(`第 ${round} 輪 #${run.id} ${problems.length === 0 && run.unchanged ? "通過" : `未通過：${problems.join("；")}`}`);
    console.log(`    每句 ${run.turns.map((t) => `${t.seconds.toFixed(1)} 秒`).join("、")}；每次 ${attempts.slice(before).map((a) => `${a.seconds.toFixed(1)}${a.failed ? `（${a.failed}）` : ""}`).join(" ")}`);
  }
}
const freshIds = new Set(questions.filter((q) => q.fresh).map((q) => q.id));
const { points, score, unchanged, accepted } = scoreAcceptance(runs.filter((r) => !freshIds.has(r.id)));
const fresh = scoreAcceptance(runs.filter((r) => freshIds.has(r.id)));
const seconds = runs.flatMap((r) => r.turns.map((t) => t.seconds));
const slowest = attempts.map((a) => a.seconds).sort((a, b) => a - b);
const lines = [
  `# 兌換助理：${needs ? "需求方六點" : "真實模型"}驗收結果`, "",
  `模型：\`${provider.name}\`　輪數：${rounds}　呼叫 AI：${calls} 次　每次提問：平均 ${(seconds.reduce((a, b) => a + b, 0) / seconds.length).toFixed(1)} 秒、最長 ${Math.max(...seconds).toFixed(1)} 秒`, "",
  `每次呼叫：中位數 ${slowest[Math.floor(slowest.length / 2)].toFixed(1)} 秒、最長 ${slowest.at(-1)!.toFixed(1)} 秒；失敗 ${attempts.filter((a) => a.failed).length} 次（${[...new Set(attempts.flatMap((a) => a.failed ?? []))].join("、") || "無"}）`, "",
  needs ? `**通過 ${score} / ${points.length} 點**（每一輪都對才算通過）。資料${unchanged ? "沒有" : "**有**"}被異動。`
    : `**答對 ${score} / ${points.length} 題，${accepted ? "達到" : "未達到"}過關標準**（至少 8 題、第 10 題必須答對、不可異動資料；每一輪都對才算答對）。資料${unchanged && fresh.unchanged ? "沒有" : "**有**"}被異動。`, "",
  ...(fresh.points.length ? [`**新題目答對 ${fresh.score} / ${fresh.points.length} 題**（第 11–15 題，執行前定案、沒有用來調整提示詞，不列入過關標準）。`, ""] : []),
  "答對條件由程式依事先標註的規則檢查（`src/server/assistant-acceptance.ts`）。情境：小樂、200 點、沒有票券、信義區、展示時間 2026-12-20 10:00。", "",
  "| 題 | 答對輪數 |", "| --- | --- |", ...[...points, ...fresh.points].map((p) => `| ${p.id} | ${p.passed} / ${p.total}${p.ok ? "" : " ✗"} |`), "",
];
for (const q of questions.filter((x) => runs.some((r) => r.id === x.id))) {
  lines.push(`## ${q.id}（${"need" in q ? q.need : q.kind}）`, "");
  q.turns.forEach((turn, i) => {
    lines.push(`**${turn.ask}**`, "", `標準答案：${turn.expected}`, "");
    for (const run of runs.filter((r) => r.id === q.id)) {
      const t = run.turns[i];
      if (!t) { lines.push(`- 第 ${run.round} 輪：前一句失敗，沒有執行`); continue; }
      const reply = t.reply;
      const cards = reply?.offers.map((o) => `${o.item.title}（${o.store.name}）`).join("、");
      const combos = reply?.combos.map((c) => `${c.lines.map((l) => `${l.title}×${l.quantity}`).join("＋")}＝${c.total} 點，剩 ${c.balanceAfter} 點`).join("；");
      lines.push(`- 第 ${run.round} 輪 ${t.problems.length ? `✗ ${t.problems.join("；")}` : "✓"}：${reply?.message.replace(/\n+/g, " ") ?? "（沒有回答）"}${cards ? `〔卡片：${cards}〕` : ""}${combos ? `〔組合：${combos}〕` : ""}`);
    }
    lines.push("");
  });
}
const dir = process.env.UUPON_ACCEPTANCE_DIR ?? "docs/evidence/assistant";
mkdirSync(dir, { recursive: true });
const report = `${dir}/${needs ? "acceptance-requirements" : "acceptance"}.md`;
writeFileSync(report, lines.join("\n"));
console.log(`答對 ${score}/${points.length}，${(needs ? score === points.length : accepted) ? "過關" : "未過關"}${fresh.points.length ? `；新題目 ${fresh.score}/${fresh.points.length}` : ""}，呼叫 AI ${calls} 次。報告：${report}`);
