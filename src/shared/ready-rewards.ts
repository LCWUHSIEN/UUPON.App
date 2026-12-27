import type { BirthdayGift } from "./birthday";
import type { CheckIn } from "./check-in";

/** 會員今天做一個動作就能拿到的平台點數：生日禮，以及再簽到 1 天就集滿的每日簽到。首頁與點數不足時用來引導。 */
export type ReadyReward =
  | { kind: "birthday-gift"; points: number; expiresOn: string | null }
  | { kind: "check-in"; points: number };

/** 資料還沒載入或讀取失敗時傳 undefined，那一項就不列出 */
export function readyRewards(gift: BirthdayGift | undefined, checkIn: CheckIn | undefined): { rewards: ReadyReward[]; total: number } {
  const rewards: ReadyReward[] = [];
  if (gift && !gift.rejection) rewards.push({ kind: "birthday-gift", points: gift.points, expiresOn: gift.expiresOn });
  if (checkIn && !checkIn.checkedToday && !checkIn.exhausted && checkIn.days === checkIn.requiredDays - 1) {
    rewards.push({ kind: "check-in", points: checkIn.points });
  }
  return { rewards, total: rewards.reduce((sum, r) => sum + r.points, 0) };
}
