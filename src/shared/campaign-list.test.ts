import { describe, expect, it } from "vitest";
import { endingInDays, sortByTodo } from "./campaign-list";
import type { DisplayStatus } from "./lifecycle";

const today = "2026-12-20";
const item = (id: string, displayStatus: DisplayStatus, startDate: string | null = "2026-12-01", endDate: string | null = "2027-01-31", publishDate: string | null = null) =>
  ({ id, displayStatus, publishDate, startDate, endDate });

describe("活動清單：待辦排前面", () => {
  it("依序是待審核、草稿、快結束的、已排程、其他已發布、已經不在進行的", () => {
    const order = sortByTodo([
      item("ended", "ended"), item("published", "published"), item("scheduled", "scheduled", "2027-01-05"),
      item("ending", "published", "2026-12-01", "2026-12-24"), item("draft", "draft"), item("cancelled", "cancelled"),
      item("upcoming", "published-not-started", "2026-12-28"), item("pending", "pending"),
    ], today).map((c) => c.id);
    expect(order).toEqual(["pending", "draft", "ending", "scheduled", "published", "upcoming", "ended", "cancelled"]);
  });
  it("待審核與已排程依發布日由近到遠，還沒填日期的在後；快結束的依結束日", () => {
    const ids = (list: ReturnType<typeof item>[]) => sortByTodo(list, today).map((c) => c.id);
    expect(ids([item("none", "pending", null), item("late", "pending", "2027-01-10"), item("near", "pending", "2027-01-20", "2027-01-31", "2026-12-21")])).toEqual(["near", "late", "none"]);
    expect(ids([item("b", "scheduled", "2027-01-20"), item("a", "scheduled", "2027-01-05")])).toEqual(["a", "b"]);
    expect(ids([item("d24", "published", "2026-12-01", "2026-12-24"), item("d21", "published", "2026-12-01", "2026-12-21")])).toEqual(["d21", "d24"]);
  });
  it("其他活動維持原本的順序，也不改動傳入的清單", () => {
    const list = [item("p2", "published"), item("p1", "published"), item("x", "draft")];
    expect(sortByTodo(list, today).map((c) => c.id)).toEqual(["x", "p2", "p1"]);
    expect(list.map((c) => c.id)).toEqual(["p2", "p1", "x"]);
  });
  it("只有會員看得到、7 天內結束的活動算快結束；最後一天是 0", () => {
    expect(endingInDays(item("a", "published", "2026-12-01", "2026-12-27"), today)).toBe(7);
    expect(endingInDays(item("a", "published", "2026-12-01", "2026-12-28"), today)).toBeNull();
    expect(endingInDays(item("a", "published", "2026-12-01", "2026-12-20"), today)).toBe(0);
    expect(endingInDays(item("a", "draft", "2026-12-01", "2026-12-22"), today)).toBeNull();
  });
});
