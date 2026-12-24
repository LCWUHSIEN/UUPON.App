/** 示範會員：首版沒有登入，會員端可以切換，用來示範好友贈券（ADR 0018） */
export const demoMembers = [
  { id: "demo-member", name: "小安" },
  { id: "demo-friend", name: "小樂" },
] as const;

export const DEMO_MEMBER_ID: string = demoMembers[0].id;
export const DEMO_FRIEND_ID: string = demoMembers[1].id;

export const isDemoMember = (id: string) => demoMembers.some((m) => m.id === id);

export const memberName = (id: string): string => demoMembers.find((m) => m.id === id)?.name ?? "會員";
