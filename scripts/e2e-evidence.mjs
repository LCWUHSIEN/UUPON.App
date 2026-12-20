// 執行端到端測試，並把截圖寫進 docs/evidence/（交付證據）。
// 平常的 npm run e2e 只把截圖存到 test-results/，不會改動已提交的證據。
// 用 Node 設定環境變數，Windows 與 macOS／Linux 都能執行。
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["playwright", "test", "--trace", "off", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, UPDATE_EVIDENCE: "1" },
});
process.exit(result.status ?? 1);
