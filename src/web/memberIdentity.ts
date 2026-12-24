import { DEMO_MEMBER_ID, isDemoMember } from "../shared/members";

const KEY = "uupon.member";

/** 首版不做登入：目前的示範會員只存在瀏覽器，可以隨時切換（ADR 0018）。 */
export function currentMemberId(): string {
  const id = localStorage.getItem(KEY);
  return id && isDemoMember(id) ? id : DEMO_MEMBER_ID;
}

export const setCurrentMemberId = (id: string) => localStorage.setItem(KEY, id);
