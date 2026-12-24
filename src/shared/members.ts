/**
 * 示範會員：首版沒有登入，會員端可以切換，用來示範好友贈券（ADR 0018）。
 * birthMonth 是虛構的生日月份，用來示範生日禮；預設的展示時間在小安的生日當月（ADR 0021）。
 */
export const demoMembers = [
  { id: "demo-member", name: "小安", birthMonth: 12 },
  { id: "demo-friend", name: "小樂", birthMonth: 6 },
] as const;

export const DEMO_MEMBER_ID: string = demoMembers[0].id;
export const DEMO_FRIEND_ID: string = demoMembers[1].id;

export const isDemoMember = (id: string) => demoMembers.some((m) => m.id === id);

export const memberName = (id: string): string => demoMembers.find((m) => m.id === id)?.name ?? "會員";
