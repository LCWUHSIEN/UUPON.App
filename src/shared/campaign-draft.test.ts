import { describe, expect, it } from "vitest";
import { campaignBriefSchema, aiDraftProposalSchema } from "./schemas";
import { copyDraft, estimateBudget, withAutoBudget } from "./campaign-draft";
import { taskTemplates } from "./templates";

const brief = {
  brandId: "brand-cloudbean", audienceId: null, goal: "推廣冬季新品", startDate: "2026-12-20",
  endDate: "2027-01-31", budget: 5000, templateId: "survey", constraints: "", autoPublish: false,
};

describe("活動需求（AI 草稿的輸入）", () => {
  it("接受完整需求，限制與自動發布有預設值", () => {
    const { constraints: _c, autoPublish: _a, ...minimal } = brief;
    expect(campaignBriefSchema.parse(minimal)).toMatchObject({ constraints: "", autoPublish: false });
  });

  it("缺少必要欄位、預算非正整數、日期格式錯誤都拒絕", () => {
    for (const bad of [{ goal: "" }, { brandId: "" }, { budget: 0 }, { budget: 1.5 }, { startDate: "明天" }, { templateId: "" }]) {
      expect(campaignBriefSchema.safeParse({ ...brief, ...bad }).success).toBe(false);
    }
  });
});

describe("AI 草稿提案的格式", () => {
  const proposal = {
    name: "活動", copy: "文案", storeIds: ["s1"], templateFields: { questions: ["q"] },
    reward: 50, quota: 100, placement: "task-center-top",
  };

  it("只接受規定欄位，獎勵與名額須為非負整數、版位須存在", () => {
    expect(aiDraftProposalSchema.safeParse(proposal).success).toBe(true);
    // 0 點、0 名額格式正確，由審核規則列為違規供修正，不當成 AI 失敗
    expect(aiDraftProposalSchema.safeParse({ ...proposal, reward: 0, quota: 0 }).success).toBe(true);
    for (const bad of [{ reward: -1 }, { quota: 1.5 }, { placement: "nowhere" }, { placement: "home-featured" }, { storeIds: [] }, { name: "" }, { extra: 1 }]) {
      expect(aiDraftProposalSchema.safeParse({ ...proposal, ...bad }).success).toBe(false);
    }
  });
});

describe("預算估算", () => {
  it("以獎勵 × 名額估算最多發出的點數，並算出剩餘與是否超支", () => {
    expect(estimateBudget(50, 100, 5000)).toEqual({ maxPoints: 5000, budget: 5000, remaining: 0, overBudget: false });
    expect(estimateBudget(50, 101, 5000)).toMatchObject({ maxPoints: 5050, remaining: -50, overBudget: true });
  });
});

describe("任務模板描述自己的草稿內容（R4）", () => {
  const ctx = { brandName: "雲豆咖啡", goal: "推廣冬季新品", constraints: "於信義店消費滿 200 元" };

  it("每個模板都提供建議獎勵與草稿專屬欄位，且通過自己的檢查", () => {
    for (const template of Object.values(taskTemplates)) {
      expect(template.suggestedReward).toBeGreaterThanOrEqual(template.minReward);
      expect(template.suggestedReward).toBeLessThanOrEqual(template.maxReward);
      expect(template.checkFields(template.draftFields(ctx))).toEqual([]);
    }
  });

  it("指定消費從限制文字讀出最低消費金額", () => {
    expect(taskTemplates.purchase.draftFields(ctx)).toEqual({ minSpend: 200 });
    expect(taskTemplates.purchase.draftFields({ ...ctx, constraints: "" })).toEqual({ minSpend: 150 });
  });
});

describe("預算自動帶入", () => {
  const draft = { reward: null as number | null, quota: null as number | null, budget: null as number | null };
  it("填好獎勵與名額就帶入，之後改獎勵或名額會跟著更新", () => {
    const reward = withAutoBudget(draft, { reward: 30 });
    expect(reward.budget).toBeNull();
    const both = withAutoBudget(reward, { quota: 200 });
    expect(both).toEqual({ reward: 30, quota: 200, budget: 6000 });
    expect(withAutoBudget(both, { quota: 100 }).budget).toBe(3000);
    expect(withAutoBudget(both, { quota: null }).budget).toBeNull();
  });
  it("自己填過不同的預算就不再改動", () => {
    const custom = withAutoBudget({ reward: 30, quota: 200, budget: 6000 }, { budget: 8000 });
    expect(custom.budget).toBe(8000);
    expect(withAutoBudget(custom, { quota: 100 }).budget).toBe(8000);
  });
});

describe("複製為新活動", () => {
  const source = {
    name: "冬季問卷", brandId: "b", storeIds: ["s"], templateId: "survey", templateFields: { questions: ["q"] }, copy: "文案",
    publishDate: "2026-12-18", startDate: "2026-12-20", endDate: "2027-01-31", reward: 50, quota: 100, budget: 5000, placement: "task-center-top" as const,
    giveaway: { name: "隨行杯", quantity: 100, pickup: "到店領取" },
  };
  it("帶入內容、名稱加上（複製），日期要重新填", () => {
    expect(copyDraft(source)).toEqual({ ...source, name: "冬季問卷（複製）", publishDate: null, startDate: null, endDate: null });
  });
  it("只帶活動內容，不帶狀態；複製過的名稱不重複加", () => {
    expect(copyDraft({ ...source, name: "冬季問卷（複製）", id: "x", status: "published" } as typeof source)).toEqual({ ...source, name: "冬季問卷（複製）", publishDate: null, startDate: null, endDate: null });
  });
});
