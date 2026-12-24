import {
  birthdayGift, birthdayGiftRejectionLabels, birthdayGiftSourceId, BIRTHDAY_GIFT_SOURCE, type BirthdayGift,
} from "../shared/birthday";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { appendPointTransaction, pointBalance } from "./points";
import { displayDate, wallClock } from "./settings";

export function memberBirthdayGift(db: Db, memberId: string): BirthdayGift {
  const today = displayDate(db);
  const birthMonth = db.prepare("SELECT birth_month FROM members WHERE id = ?").pluck().get(memberId) as number | null | undefined;
  const { claimed, issued } = db.prepare(
    `SELECT COALESCE(MAX(source_id = ?), 0) AS claimed, COUNT(*) AS issued
     FROM point_transactions WHERE source_kind = '${BIRTHDAY_GIFT_SOURCE}' AND source_id LIKE ?`,
  ).get(birthdayGiftSourceId(memberId, today), birthdayGiftSourceId("%", today)) as { claimed: number; issued: number };
  return birthdayGift(birthMonth ?? null, today, { claimed: claimed === 1, issued });
}

/** 領取生日禮：檢查與發點在同一個交易內 */
export function claimBirthdayGift(db: Db, memberId: string): { gift: BirthdayGift; balance: number } {
  return db.transaction(() => {
    const { rejection, points } = memberBirthdayGift(db, memberId);
    if (rejection) {
      const message = birthdayGiftRejectionLabels[rejection];
      throw new HttpError(409, message, [{ code: rejection, message }]);
    }
    appendPointTransaction(db, {
      memberId, campaignId: null, sourceKind: BIRTHDAY_GIFT_SOURCE, sourceId: birthdayGiftSourceId(memberId, displayDate(db)),
      delta: points, at: wallClock(),
    });
    return { gift: memberBirthdayGift(db, memberId), balance: pointBalance(db, memberId) };
  }).immediate();
}
