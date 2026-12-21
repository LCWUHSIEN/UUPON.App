/** 預算估算：獎勵 × 名額 = 最多會發出的點數，與預算比較。 */
export function estimateBudget(reward: number, quota: number, budget: number) {
  const maxPoints = reward * quota;
  return { maxPoints, budget, remaining: budget - maxPoints, overBudget: maxPoints > budget };
}

export type BudgetEstimate = ReturnType<typeof estimateBudget>;
