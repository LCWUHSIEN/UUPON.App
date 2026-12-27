import { operationGroups, type LogPage, type Operation, type OperationGroup, type OperationPage, type TargetKind } from "../shared/operation-log";
import type { IssueReason, IssueSource, SystemIssue } from "../shared/system-issues";
import type { Db } from "./db";
import { wallClock } from "./settings";

const PAGE_SIZE = 20;
const DETAIL_MAX = 300;

export function logOperation(
  db: Db, actor: string, action: string, target: { kind: TargetKind; id: string; name: string }, detail = "",
): void {
  db.prepare(
    "INSERT INTO operation_log (at, actor, action, target_kind, target_id, target_name, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(wallClock(), actor, action, target.kind, target.id, target.name, detail);
}

/** 操作紀錄：合併活動紀錄與其他操作，最近的在前。 */
export function listOperations(db: Db, { page, group, actor, from, to }: {
  page: number; group?: OperationGroup; actor?: string; from?: string; to?: string;
}): OperationPage {
  const actions: readonly string[] = group ? operationGroups[group].actions : [];
  // at 是 YYYY-MM-DDTHH:MM:SS，取前 10 個字就是日期
  const filters = [
    group && { sql: `action IN (${actions.map(() => "?").join(", ")})`, values: actions },
    actor !== undefined && { sql: "actor = ?", values: [actor] },
    from !== undefined && { sql: "substr(at, 1, 10) >= ?", values: [from] },
    to !== undefined && { sql: "substr(at, 1, 10) <= ?", values: [to] },
  ].filter((f) => typeof f === "object");
  const values = filters.flatMap((f) => f.values);
  const source = `(
    SELECT l.at, l.actor, l.action, 'campaign' AS targetKind, l.campaign_id AS targetId, c.name AS targetName, l.detail, l.id
      FROM campaign_log l JOIN campaigns c ON c.id = l.campaign_id
    UNION ALL
    SELECT at, actor, action, target_kind, target_id, target_name, detail, id FROM operation_log
  ) s ${filters.length > 0 ? `WHERE ${filters.map((f) => f.sql).join(" AND ")}` : ""}`;
  return db.transaction(() => ({
    total: db.prepare(`SELECT COUNT(*) FROM ${source}`).pluck().get(...values) as number,
    pageSize: PAGE_SIZE,
    items: db.prepare(
      `SELECT CASE targetKind WHEN 'campaign' THEN 'c' ELSE 'o' END || id AS id, at, actor, action, targetKind, targetId, targetName, detail FROM ${source}
       ORDER BY at DESC, targetKind = 'campaign', s.id DESC LIMIT ? OFFSET ?`,
    ).all(...values, PAGE_SIZE, (page - 1) * PAGE_SIZE) as Operation[],
    actors: db.prepare("SELECT actor FROM campaign_log UNION SELECT actor FROM operation_log ORDER BY actor").pluck().all() as string[],
  }))();
}

/** 記下系統問題。記錄本身失敗時只寫到伺服器記錄，不影響原本的回應。 */
export function recordIssue(db: Db, issue: { source: IssueSource; reason: IssueReason; provider?: string; detail: string }): void {
  try {
    db.prepare("INSERT INTO system_issues (at, source, reason, provider, detail) VALUES (?, ?, ?, ?, ?)")
      .run(wallClock(), issue.source, issue.reason, issue.provider ?? null, issue.detail.slice(0, DETAIL_MAX));
  } catch (error) {
    console.error("系統問題沒有記錄成功", error);
  }
}

export function listIssues(db: Db, page: number): LogPage<SystemIssue> {
  return db.transaction(() => ({
    total: db.prepare("SELECT COUNT(*) FROM system_issues").pluck().get() as number,
    pageSize: PAGE_SIZE,
    items: db.prepare("SELECT id, at, source, reason, provider, detail FROM system_issues ORDER BY id DESC LIMIT ? OFFSET ?")
      .all(PAGE_SIZE, (page - 1) * PAGE_SIZE) as SystemIssue[],
  }))();
}
