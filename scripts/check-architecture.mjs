// 骨架規則的自動檢查（AGENTS.md R2、R3、R4、R6）。以文字比對掃描 src/，有違規就列出並以代碼 1 結束。
// 例外只能寫在下面的 allowed 清單，並附上理由，讓審查時看得到。
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");

/** 例外：檔案 + 規則 + 理由 */
const allowed = [
  { file: "src/server/settings.ts", rule: "R6", reason: "wallClock() 是活動紀錄用的真實時間（AGENTS.md R6 的明文例外）" },
];

/** src/shared 可以引用的外部套件：不依賴任何框架 */
const sharedPackages = new Set(["zod"]);

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const toPosix = (path) => relative(root, path).split(sep).join("/");
const layerOf = (posix) => posix.match(/^src\/(shared|server|web)\//)?.[1];

const rules = [
  {
    id: "R3",
    applies: (file) => /^src\/web\/(admin|member)\//.test(file),
    pattern: /\b(style|className)=/,
    message: "頁面不可以寫 style= 或 className=，請用 src/web/ui/ 的元件",
  },
  {
    id: "R3",
    applies: (file) => /^src\/web\/(admin|member)\//.test(file),
    pattern: /<(input|select|textarea|button|label|fieldset)[\s>/]/,
    message: "頁面不可以直接用原生表單元素，請用 src/web/ui/ 的元件",
  },
  {
    id: "R3",
    applies: (file) => file.startsWith("src/") && !file.startsWith("src/web/ui/"),
    pattern: /["']@(astryxdesign|stylexjs)\//,
    message: "只有 src/web/ui/ 可以引用 Astryx，頁面請用 src/web/ui/ 的元件（ADR 0009）",
  },
  {
    id: "R4",
    applies: (file) => file.startsWith("src/"),
    pattern: /templateId\s*(===|!==|==|!=)/,
    message: "不可以比對 templateId，任務種類的差異請寫在 src/shared/templates.ts 的模板上",
  },
  {
    id: "R6",
    applies: (file) => /^src\/(shared|server)\//.test(file),
    pattern: /new Date\(\s*\)|Date\.now\(/,
    message: "判斷「現在」要用展示時間（getDisplayTime / displayDate），不可以用 new Date() 或 Date.now()",
  },
];

/** R2：引用方向只有 web → shared、server → shared；shared 只能引用自己與允許的套件 */
function checkImport(file, specifier) {
  const layer = layerOf(file);
  if (specifier.startsWith(".")) {
    const target = toPosix(resolve(dirname(join(root, file)), specifier));
    const targetLayer = layerOf(target + "/");
    if (!targetLayer || targetLayer === layer || targetLayer === "shared") return null;
    return `${layer} 不可以引用 ${targetLayer}（${specifier}）；引用方向只有 web → shared、server → shared`;
  }
  if (layer === "shared" && !sharedPackages.has(specifier)) {
    return `src/shared 不可以依賴外部套件 ${specifier}；只允許 ${[...sharedPackages].join("、")}`;
  }
  return null;
}

const importPattern = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
const violations = [];
for (const path of walk(src)) {
  const file = toPosix(path);
  const lines = readFileSync(path, "utf8").split("\n");
  lines.forEach((line, i) => {
    const where = `${file}:${i + 1}`;
    for (const [, imported] of line.matchAll(importPattern)) {
      const importProblem = checkImport(file, imported);
      if (importProblem) violations.push(`${where} [R2] ${importProblem}`);
    }
    for (const rule of rules) {
      if (!rule.applies(file) || !rule.pattern.test(line)) continue;
      if (allowed.some((a) => a.file === file && a.rule === rule.id)) continue;
      violations.push(`${where} [${rule.id}] ${rule.message}`);
    }
  });
}

if (violations.length > 0) {
  console.error(`骨架規則檢查失敗，共 ${violations.length} 處：`);
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log("骨架規則檢查通過（R2 引用方向、R3 頁面元件與 Astryx、R4 模板、R6 展示時間）");
