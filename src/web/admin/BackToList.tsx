import { BackLink } from "../ui";

/** 清單目前的篩選（網址的查詢字串）。離開清單再返回時沿用，不必重新篩選 */
let lastSearch = "";
export const rememberListSearch = (search: string) => { lastSearch = search; };

export function BackToList() {
  return <BackLink to={`/admin${lastSearch}`}>返回活動清單</BackLink>;
}
