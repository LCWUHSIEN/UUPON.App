/**
 * 端到端測試截圖的存放位置。
 * 平常存到被 git 忽略的 test-results/evidence/，跑測試不會改動已提交的證據；
 * 要更新 docs/evidence/ 裡的交付證據時，執行 npm run e2e:evidence。
 */
export function evidence(file: string): string {
  const root = process.env.UPDATE_EVIDENCE === "1" ? "docs/evidence" : "test-results/evidence";
  return `${root}/${file}`;
}
