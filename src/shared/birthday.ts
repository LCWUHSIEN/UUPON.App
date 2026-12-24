/** 生日禮（ADR 0021）：生日當月可以領取點數，每年一次。月份與年份以展示時間判斷。 */
export const BIRTHDAY_GIFT_SOURCE = "birthday-gift";
export const BIRTHDAY_GIFT_POINTS = 50;
/** 每年全部會員合計的份數上限，預算上限是份數乘以點數（示範用的數字） */
export const BIRTHDAY_GIFT_YEARLY_QUOTA = 1000;

export const birthdayGiftRejectionLabels = {
  "not-birthday-month": "生日禮只能在生日當月領取。",
  "birthday-gift-claimed": "你已經領取今年的生日禮。",
  "birthday-gift-exhausted": "今年的生日禮已經發完。",
} as const;
export type BirthdayGiftRejection = keyof typeof birthdayGiftRejectionLabels;

export interface BirthdayGift {
  points: number;
  /** 不能領取的原因；可以領取時是 null */
  rejection: BirthdayGiftRejection | null;
  /** 生日當月的最後一天；不是生日當月時是 null，不透露生日月份 */
  expiresOn: string | null;
}

/** 每位會員每年一筆，用來防止重複發點 */
export const birthdayGiftSourceId = (memberId: string, today: string) => `${memberId}:${today.slice(0, 4)}`;

/** birthMonth 沒有資料時是 null；issued 是今年已發出的份數 */
export function birthdayGift(birthMonth: number | null, today: string, usage: { claimed: boolean; issued: number }): BirthdayGift {
  const [year, month] = today.split("-").map(Number);
  const inMonth = birthMonth === month;
  return {
    points: BIRTHDAY_GIFT_POINTS,
    rejection: usage.claimed ? "birthday-gift-claimed" : !inMonth ? "not-birthday-month"
      : usage.issued >= BIRTHDAY_GIFT_YEARLY_QUOTA ? "birthday-gift-exhausted" : null,
    expiresOn: inMonth ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) : null,
  };
}
