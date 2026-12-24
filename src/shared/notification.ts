import type { BirthdayGift } from "./birthday";
import type { Placement } from "./campaign";
import { isGiftOpen, type StoredGiftStatus } from "./gift";
import type { TicketStatus } from "./redemption";

/**
 * 會員端的 App 內通知（ADR 0020）。通知不另外存，每次由目前的活動、票券與贈送算出；只保存哪些已讀。
 * 日期一律以展示時間判斷。
 */

/** 票券到期前幾天提醒；每個階段各提醒一次 */
export const TICKET_REMINDER_DAYS = [7, 1] as const;
/** 還沒參與的活動，結束前幾天提醒 */
export const CAMPAIGN_ENDING_DAYS = 3;
/** 活動開始後幾天內算新活動；連結過期的通知也保留這麼多天 */
export const RECENT_DAYS = 7;
/** 新活動與推薦活動合計最多幾則，避免洗版 */
export const CAMPAIGN_NOTICE_LIMIT = 5;
/** 好友已領取的通知保留最近幾則 */
export const CLAIMED_NOTICE_LIMIT = 5;

export const notificationKinds = {
  "birthday-gift": "生日禮",
  "ticket-expiring": "票券到期",
  "campaign-ending": "活動即將結束",
  "gift-expired": "贈送過期",
  "gift-claimed": "好友已領取",
  "campaign-recommended": "推薦活動",
  "campaign-new": "新活動",
} as const;
export type NotificationKind = keyof typeof notificationKinds;

export interface Notification {
  /** 同一件事的代號固定，用來記錄已讀 */
  key: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** 點通知後前往的內容 */
  target: { type: "task" | "ticket"; id: string } | { type: "tickets" | "birthday" };
}
export interface MemberNotification extends Notification { read: boolean }
export interface MemberNotifications { notifications: MemberNotification[]; unread: number }

export interface NotificationSources {
  /** 展示時間 */
  now: string;
  /** 會員目前可以參與、還沒完成的任務 */
  tasks: { id: string; name: string; brand: { name: string; categoryId: string }; reward: number | null; startDate: string; endDate: string; placement: Placement | null }[];
  /** 會員的興趣與使用習慣的類別 */
  preferredCategoryIds: string[];
  tickets: { id: string; title: string; status: TicketStatus; expiresOn: string | null }[];
  birthday: BirthdayGift;
  /** 會員送出的贈送，最近的在前 */
  gifts: { id: string; ticketId: string; title: string; to: string | null; status: StoredGiftStatus; expiresAt: string }[];
}

const daysUntil = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
const remaining = (days: number) => (days === 0 ? "今天是最後一天" : `還有 ${days} 天`);

/** 依急迫程度排列：生日禮、快到期、即將結束、贈送，最後是活動 */
export function memberNotices({ now, tasks, preferredCategoryIds, tickets, birthday, gifts }: NotificationSources): Notification[] {
  const today = now.slice(0, 10);

  // 領取後就不再通知；代號含年份，每年各通知一次
  const birthdayNotices: Notification[] = birthday.rejection ? [] : [{
    key: `birthday-gift:${today.slice(0, 4)}`, kind: "birthday-gift", title: `生日快樂！送你 ${birthday.points} 點`,
    body: `${birthday.expiresOn}（含當日）前可以領取。`, target: { type: "birthday" },
  }];

  const expiring = tickets.flatMap((t): (Notification & { days: number })[] => {
    if (t.status !== "unused" || !t.expiresOn) return [];
    const days = daysUntil(t.expiresOn, today);
    const stage = TICKET_REMINDER_DAYS.filter((limit) => days >= 0 && days <= limit).at(-1);
    return stage === undefined ? [] : [{
      key: `ticket-expiring:${t.id}:${stage}`, kind: "ticket-expiring", days,
      title: `${t.title}快到期了`, body: `${remaining(days)}，有效至 ${t.expiresOn}（含當日）。`, target: { type: "ticket", id: t.id },
    }];
  }).sort((a, b) => a.days - b.days).map(({ days: _days, ...notice }) => notice);

  const isEnding = (endDate: string) => daysUntil(endDate, today) <= CAMPAIGN_ENDING_DAYS;
  const reward = (points: number | null) => (points ? `完成可得 ${points} 點` : "可以參與");
  const ending = tasks.filter((t) => isEnding(t.endDate)).sort((a, b) => a.endDate.localeCompare(b.endDate)).map((t): Notification => ({
    key: `campaign-ending:${t.id}`, kind: "campaign-ending", title: `${t.name}即將結束`,
    body: `${t.brand.name}｜${reward(t.reward)}，${remaining(daysUntil(t.endDate, today))}。`, target: { type: "task", id: t.id },
  }));

  const expiredGifts = gifts
    .filter((g) => g.status === "pending" && !isGiftOpen(g, now) && daysUntil(today, g.expiresAt.slice(0, 10)) <= RECENT_DAYS)
    // 票券還能用才提醒；已經重新贈送、使用或失效就不必
    .filter((g) => tickets.some((t) => t.id === g.ticketId && t.status === "unused"))
    .map((g): Notification => ({
      key: `gift-expired:${g.id}`, kind: "gift-expired", title: `${g.title}沒有人領取`,
      body: "贈送連結已經過期，票券恢復為可以使用，也可以再送一次。", target: { type: "ticket", id: g.ticketId },
    }));
  const claimedGifts = gifts.filter((g) => g.status === "claimed").slice(0, CLAIMED_NOTICE_LIMIT).map((g): Notification => ({
    key: `gift-claimed:${g.id}`, kind: "gift-claimed", title: `${g.to ?? "好友"}領取了你送的票券`, body: g.title, target: { type: "tickets" },
  }));

  const recommended = (t: NotificationSources["tasks"][number]) => t.placement === "recommended" || preferredCategoryIds.includes(t.brand.categoryId);
  const fresh = tasks
    .filter((t) => !isEnding(t.endDate) && daysUntil(today, t.startDate) <= RECENT_DAYS)
    .sort((a, b) => Number(recommended(b)) - Number(recommended(a)) || b.startDate.localeCompare(a.startDate) || (a.id < b.id ? -1 : 1))
    .slice(0, CAMPAIGN_NOTICE_LIMIT)
    // 代號不分推薦與新活動：會員改了興趣，看過的活動不會再通知一次
    .map((t): Notification => ({
      key: `campaign:${t.id}`, kind: recommended(t) ? "campaign-recommended" : "campaign-new", title: t.name,
      body: `${t.brand.name}｜${reward(t.reward)}，活動到 ${t.endDate}。`, target: { type: "task", id: t.id },
    }));

  return [...birthdayNotices, ...expiring, ...ending, ...expiredGifts, ...claimedGifts, ...fresh];
}
