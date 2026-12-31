import { pickEasyTasks, surveyQuestionCount } from "../shared/easy-tasks";
import { HABIT_WINDOW, pickRecommendations, type RecommendedTask, type Recommendations } from "../shared/recommendation";
import { TASK_GRANT_SOURCE } from "../shared/points";
import { taskGrantEligibility } from "../shared/task-verification";
import { getTaskTemplate } from "../shared/templates";
import { listCampaigns } from "./campaigns";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { grantUsage } from "./points";
import { displayDate } from "./settings";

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

/** 使用習慣：會員最近的完成任務、兌換與門市核銷紀錄，所屬品牌的類別 */
function habitCategoryIds(db: Db, memberId: string): string[] {
  return db.prepare(
    `SELECT DISTINCT b.category_id FROM (
       SELECT brand_id FROM (
         SELECT c.brand_id, p.at, p.id FROM point_transactions p JOIN campaigns c ON c.id = p.campaign_id
           WHERE p.member_id = @memberId AND p.source_kind = '${TASK_GRANT_SOURCE}'
         UNION ALL
         SELECT brand_id, at, id FROM redemptions WHERE member_id = @memberId
         UNION ALL
         SELECT r.brand_id, u.at, u.id FROM ticket_uses u JOIN tickets t ON t.id = u.ticket_id
           JOIN redemptions r ON r.id = t.redemption_id WHERE t.holder_id = @memberId
       ) ORDER BY at DESC, id LIMIT ${HABIT_WINDOW}
     ) h JOIN brands b ON b.id = h.brand_id`,
  ).pluck().all({ memberId }) as string[];
}

/**
 * 可參與的任務：依平台規則判定可領點（taskGrantEligibility 已包含「會員端看得到」），
 * 完成條件由任務模板提供。
 */
export function eligibleTasks(db: Db, memberId: string) {
  const today = displayDate(db);
  const brands = new Map(
    (db.prepare(
      "SELECT b.id, b.name, c.id AS categoryId, c.name AS category FROM brands b JOIN categories c ON c.id = b.category_id",
    ).all() as RecommendedTask["brand"][]).map((b) => [b.id, b]),
  );
  return listCampaigns(db)
    .filter((c) => taskGrantEligibility(c, today, grantUsage(db, memberId, c)) === "eligible")
    .flatMap((c) => {
      const template = getTaskTemplate(c.templateId);
      const brand = c.brandId ? brands.get(c.brandId) : undefined;
      if (!template || !brand) return [];
      return [{
        id: c.id, name: c.name, copy: c.copy, brand, reward: c.reward, startDate: c.startDate ?? "", endDate: c.endDate ?? "",
        requirement: template.requirement(c.templateFields), isSurvey: Boolean(template.survey),
        questionCount: surveyQuestionCount(c.templateId, c.templateFields),
      }];
    });
}

/** 會員的興趣，加上最近使用紀錄的類別 */
export const preferredCategoryIds = (db: Db, memberId: string): string[] =>
  [...memberInterests(db, memberId).selected, ...habitCategoryIds(db, memberId)];

/** 首頁的立即累點：可參與的任務裡容易完成的（ADR 0038），活動內容由呼叫端補上 */
export const easyTasks = (db: Db, memberId: string) =>
  pickEasyTasks(eligibleTasks(db, memberId)).map(({ id, questionCount }) => ({ id, questionCount: questionCount! }));

/**
 * 任務推薦：可參與與否與挑選方式都由平台規則決定，不呼叫 AI（ADR 0016、0030）。
 * personalized：會員有興趣或使用習慣，相符的類別排在前面；畫面用來說明排序方式。
 */
export function memberRecommendations(db: Db, memberId: string): Recommendations {
  const preferred = preferredCategoryIds(db, memberId);
  return {
    personalized: preferred.length > 0,
    tasks: pickRecommendations(eligibleTasks(db, memberId), preferred)
      .map(({ startDate: _start, endDate: _end, questionCount: _count, ...t }) => ({ ...t, eligibility: "eligible" })),
  };
}
