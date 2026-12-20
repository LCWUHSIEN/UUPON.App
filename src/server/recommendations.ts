import { isVisibleToMembers } from "../shared/lifecycle";
import { orderByRanking, type RecommendedTask } from "../shared/recommendation";
import { taskRankingSchema } from "../shared/schemas";
import { taskGrantEligibility } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import type { TaskRankingProvider } from "./ai/task-ranking";
import { listCampaigns } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { grantUsage } from "./points";
import { displayDate, getAiFailure } from "./settings";

interface CategoryRow {
  id: string;
  name: string;
}

export function memberInterests(db: Db, memberId: string) {
  const categories = db.prepare("SELECT id, name FROM categories ORDER BY sort_order").all() as CategoryRow[];
  const selected = db.prepare(
    `SELECT m.category_id FROM member_interests m JOIN categories c ON c.id = m.category_id
     WHERE m.member_id = ? ORDER BY c.sort_order`,
  ).pluck().all(memberId) as string[];
  return { categories, selected };
}

export function setMemberInterests(db: Db, memberId: string, categoryIds: string[]) {
  const known = new Set(db.prepare("SELECT id FROM categories").pluck().all() as string[]);
  if (categoryIds.some((id) => !known.has(id))) throw new HttpError(422, "不存在的品牌類別");
  db.transaction(() => {
    db.prepare("DELETE FROM member_interests WHERE member_id = ?").run(memberId);
    const insert = db.prepare("INSERT INTO member_interests (member_id, category_id) VALUES (?, ?)");
    for (const id of new Set(categoryIds)) insert.run(memberId, id);
  })();
  return memberInterests(db, memberId);
}

function aiUnavailable(): never {
  const message = "推薦暫時無法提供，以下為一般任務清單。";
  throw new HttpError(503, message, [{ code: "ai-unavailable", message }]);
}

function requirementOf(templateId: string | null, templateFields: Record<string, unknown>): string | null {
  const template = getTaskTemplate(templateId);
  if (template?.survey) return `品牌問卷：${template.survey.requirement}`;
  if (template?.purchase) return `指定消費：在適用門市消費滿 NT$${String(templateFields.minSpend)}，驗證一筆模擬 POS 交易。`;
  return null;
}

/** 可以參與的任務：會員端看得到、模板支援、且依平台規則判定可領點。依活動開始日、再依活動編號排列。 */
function eligibleTasks(db: Db, memberId: string) {
  const today = displayDate(db);
  const brands = new Map(
    (db.prepare("SELECT b.id, b.name, c.name AS category FROM brands b JOIN categories c ON c.id = b.category_id").all() as
      { id: string; name: string; category: string }[]).map((b) => [b.id, b]),
  );
  return listCampaigns(db)
    .filter((c) => isVisibleToMembers(c, today))
    .filter((c) => taskGrantEligibility(c, today, grantUsage(db, memberId, c.id)) === "eligible")
    .flatMap((c) => {
      const requirement = requirementOf(c.templateId, c.templateFields);
      const brand = c.brandId ? brands.get(c.brandId) : undefined;
      if (!requirement || !brand) return [];
      return [{ id: c.id, name: c.name, copy: c.copy, brand, reward: c.reward, startDate: c.startDate ?? "", requirement }];
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 任務推薦：平台規則決定候選任務，AI 只排序。AI 失敗時丟出 503。 */
export async function memberRecommendations(db: Db, memberId: string, provider: TaskRankingProvider) {
  if (getAiFailure(db)) aiUnavailable();
  const { categories, selected } = memberInterests(db, memberId);
  const interests = categories.filter((c) => selected.includes(c.id)).map((c) => c.name);
  const candidates = eligibleTasks(db, memberId);
  let output: unknown;
  try {
    output = await provider.rank({
      interests, tasks: candidates.map((t) => ({ id: t.id, name: t.name, category: t.brand.category })),
    });
  } catch {
    aiUnavailable();
  }
  const ranking = taskRankingSchema.safeParse(output);
  const ordered = ranking.success ? orderByRanking(candidates, ranking.data) : null;
  if (!ordered) aiUnavailable();
  const tasks: RecommendedTask[] = ordered.map(({ startDate: _start, ...t }) => ({
    ...t, eligibility: "eligible", matched: interests.includes(t.brand.category),
  }));
  return {
    ai: { provider: provider.name, simulated: provider.simulated },
    interests: categories.filter((c) => selected.includes(c.id)),
    tasks,
  };
}
