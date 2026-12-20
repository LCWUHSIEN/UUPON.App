// Migration 檢查（AGENTS.md R5）：
// 1. 已合併的 migration 不可以修改或刪除：與基準分支（預設 origin/main）的分岔點比較，只允許新增檔案。
// 2. 編號不可以重複。
// 用法：node scripts/check-migrations.mjs [基準，預設 origin/main]
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

const dir = "src/server/migrations";
const base = process.argv[2] ?? "origin/main";
const problems = [];

// 編號不可以重複
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const byNumber = new Map();
for (const file of files) {
  const number = file.match(/^(\d+)_/)?.[1];
  if (!number) problems.push(`${file}：檔名要以編號開頭，例如 007_說明.sql`);
  else byNumber.set(number, [...(byNumber.get(number) ?? []), file]);
}
for (const [number, same] of byNumber) {
  if (same.length > 1) problems.push(`編號 ${number} 重複：${same.join("、")}，請改成下一個編號`);
}

// 已合併的 migration 不可以修改或刪除
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
let mergeBase = null;
try {
  mergeBase = git("merge-base", base, "HEAD");
} catch {
  console.log(`找不到基準 ${base}，略過「已合併的 migration 不可修改」的檢查（請先 git fetch）`);
}
if (mergeBase) {
  // 比較工作目錄與分岔點：包含尚未提交的修改；基準之後別人新增的檔案不會被誤判
  const changes = git("diff", "--name-status", mergeBase, "--", dir).split("\n").filter(Boolean);
  for (const change of changes) {
    const [status, ...paths] = change.split("\t");
    if (status !== "A") problems.push(`${paths.join(" → ")}：已合併的 migration 不可以修改或刪除（${status}），請新增一個新編號的檔案`);
  }
}

if (problems.length > 0) {
  console.error(`Migration 檢查失敗，共 ${problems.length} 處：`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`Migration 檢查通過（${files.length} 個檔案，比較基準 ${mergeBase ? base : "略過"}）`);
