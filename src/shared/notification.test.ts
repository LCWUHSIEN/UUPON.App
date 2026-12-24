import { describe, expect, it } from "vitest";
import { CAMPAIGN_NOTICE_LIMIT, memberNotices, type NotificationSources } from "./notification";

const task = (id: string, more: Partial<NotificationSources["tasks"][number]> = {}) =>
  ({ id, name: id, brand: { name: "品牌", categoryId: "coffee" }, reward: 30, startDate: "2026-12-20", endDate: "2027-01-31", placement: null, ...more });
const ticket = (expiresOn: string | null, status: "unused" | "used" | "expired" | "gifting" = "unused") => ({ id: "t1", title: "拿鐵券", status, expiresOn });
const gift = (more: Partial<NotificationSources["gifts"][number]> = {}) =>
  ({ id: "g1", ticketId: "t1", title: "拿鐵券", to: null, status: "pending" as const, expiresAt: "2026-12-20T09:00", ...more });
const notices = (sources: Partial<NotificationSources>) =>
  memberNotices({ now: "2026-12-20T10:00", tasks: [], preferredCategoryIds: [], tickets: [], gifts: [], birthday: { points: 50, rejection: "not-birthday-month", expiresOn: null }, ...sources });
const keys = (sources: Partial<NotificationSources>) => notices(sources).map((n) => n.key);

describe("App 內通知", () => {
  it("生日禮可以領取時排在最前面，領取後消失", () => {
    const birthday = { points: 50, rejection: null, expiresOn: "2026-12-31" };
    expect(keys({ birthday, tickets: [ticket("2026-12-21")] })).toEqual(["birthday-gift:2026", "ticket-expiring:t1:1"]);
    expect(keys({ birthday: { ...birthday, rejection: "birthday-gift-claimed" } })).toEqual([]);
  });
  it("票券到期前 7 天與前 1 天各提醒一次；到期當天仍提醒", () => {
    expect(keys({ tickets: [ticket("2026-12-28")] })).toEqual([]);
    expect(keys({ tickets: [ticket("2026-12-27")] })).toEqual(["ticket-expiring:t1:7"]);
    expect(keys({ tickets: [ticket("2026-12-22")] })).toEqual(["ticket-expiring:t1:7"]);
    expect(keys({ tickets: [ticket("2026-12-21")] })).toEqual(["ticket-expiring:t1:1"]);
    expect(notices({ tickets: [ticket("2026-12-20")] })[0]).toMatchObject({ key: "ticket-expiring:t1:1", body: expect.stringContaining("今天是最後一天") });
  });
  it("已使用、已失效、贈送中或沒有期限的票券不提醒", () => {
    expect(keys({ tickets: [ticket("2026-12-21", "used")] })).toEqual([]);
    expect(keys({ tickets: [ticket("2026-12-19", "expired")] })).toEqual([]);
    expect(keys({ tickets: [ticket("2026-12-21", "gifting")] })).toEqual([]);
    expect(keys({ tickets: [ticket(null)] })).toEqual([]);
  });
  it("開始 7 天內的活動算新活動；符合興趣或指定推薦的是推薦活動，排在前面", () => {
    const tasks = [task("new", { startDate: "2026-12-13" }), task("old", { startDate: "2026-12-12" }),
      task("liked", { startDate: "2026-12-15", brand: { name: "品牌", categoryId: "bakery" } }), task("picked", { startDate: "2026-12-14", placement: "recommended" })];
    expect(notices({ tasks, preferredCategoryIds: ["bakery"] }).map((n) => [n.key, n.kind])).toEqual([
      ["campaign:liked", "campaign-recommended"], ["campaign:picked", "campaign-recommended"], ["campaign:new", "campaign-new"],
    ]);
  });
  it("活動 3 天內結束時改為提醒即將結束，不重複通知；活動通知有上限", () => {
    expect(keys({ tasks: [task("a", { endDate: "2026-12-23" }), task("b", { endDate: "2026-12-24" })] })).toEqual(["campaign-ending:a", "campaign:b"]);
    expect(keys({ tasks: Array.from({ length: 9 }, (_, i) => task(`c${i}`)) })).toHaveLength(CAMPAIGN_NOTICE_LIMIT);
  });
  it("好友領取、連結過期會通知贈送者；等待領取、已收回，或票券已不能用時不通知", () => {
    const tickets = [ticket(null)];
    expect(notices({ gifts: [gift({ status: "claimed", to: "小樂" })] })[0]).toMatchObject({ key: "gift-claimed:g1", title: "小樂領取了你送的票券" });
    expect(keys({ tickets, gifts: [gift()] })).toEqual(["gift-expired:g1"]);
    expect(keys({ tickets, gifts: [gift({ expiresAt: "2026-12-20T10:00" })] })).toEqual([]);
    expect(keys({ tickets, gifts: [gift({ status: "cancelled" })] })).toEqual([]);
    expect(keys({ tickets, gifts: [gift({ expiresAt: "2026-12-12T10:00" })] })).toEqual([]);
    expect(keys({ tickets: [ticket(null, "used")], gifts: [gift()] })).toEqual([]);
  });
});
