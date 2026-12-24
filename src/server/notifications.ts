import { memberName } from "../shared/members";
import { memberNotices, type MemberNotifications, type NotificationSources } from "../shared/notification";
import { memberBirthdayGift } from "./birthday";
import type { Db } from "./db";
import { eligibleTasks, preferredCategoryIds } from "./recommendations";
import { memberTickets } from "./redemptions";
import { getDisplayTime, wallClock } from "./settings";

function sentGiftHistory(db: Db, memberId: string): NotificationSources["gifts"] {
  const rows = db.prepare(
    `SELECT g.id, g.ticket_id AS ticketId, r.item_name AS title, g.to_member_id AS toMemberId, g.status, g.expires_at AS expiresAt
     FROM ticket_gifts g JOIN tickets t ON t.id = g.ticket_id JOIN redemptions r ON r.id = t.redemption_id
     WHERE g.from_member_id = ? ORDER BY COALESCE(g.closed_at, g.created_at) DESC, g.id`,
  ).all(memberId) as (Omit<NotificationSources["gifts"][number], "to"> & { toMemberId: string | null })[];
  return rows.map(({ toMemberId, ...gift }) => ({ ...gift, to: toMemberId && memberName(toMemberId) }));
}

export function memberNotifications(db: Db, memberId: string): MemberNotifications {
  return db.transaction(() => {
    const read = new Set(db.prepare("SELECT key FROM notification_reads WHERE member_id = ?").pluck().all(memberId) as string[]);
    const notifications = memberNotices({
      now: getDisplayTime(db), tasks: eligibleTasks(db, memberId), preferredCategoryIds: preferredCategoryIds(db, memberId),
      tickets: memberTickets(db, memberId), birthday: memberBirthdayGift(db, memberId), gifts: sentGiftHistory(db, memberId),
    }).map((n) => ({ ...n, read: read.has(n.key) }));
    return { notifications, unread: notifications.filter((n) => !n.read).length };
  })();
}

/** 標示已讀。只接受會員目前真的有的通知，其他代號忽略。 */
export function readNotifications(db: Db, memberId: string, keys: string[]): MemberNotifications {
  return db.transaction(() => {
    const current = new Set(memberNotifications(db, memberId).notifications.map((n) => n.key));
    const insert = db.prepare("INSERT OR IGNORE INTO notification_reads (member_id, key, at) VALUES (?, ?, ?)");
    for (const key of keys) if (current.has(key)) insert.run(memberId, key, wallClock());
    return memberNotifications(db, memberId);
  }).immediate();
}
