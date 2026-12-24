import {
  CHECK_IN_DAYS, CHECK_IN_SOURCE, checkInExhaustedMessage, checkInSourceId, checkInStatus, type CheckIn, type CheckInResult,
} from "../shared/check-in";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { appendPointTransaction, pointBalance } from "./points";
import { displayDate, wallClock } from "./settings";

function totalDays(db: Db, memberId: string): number {
  return db.prepare("SELECT COUNT(*) FROM daily_check_ins WHERE member_id = ?").pluck().get(memberId) as number;
}

export function memberCheckIn(db: Db, memberId: string): CheckIn {
  const today = displayDate(db);
  const checkedToday = db.prepare("SELECT 1 FROM daily_check_ins WHERE member_id = ? AND date = ?").get(memberId, today) !== undefined;
  const issued = db.prepare(`SELECT COUNT(*) FROM point_transactions WHERE source_kind = '${CHECK_IN_SOURCE}' AND source_id LIKE ?`)
    .pluck().get(checkInSourceId("%", today, "%")) as number;
  return checkInStatus(totalDays(db, memberId), checkedToday, issued);
}

/** 今天簽到；集滿時在同一個交易發點。同一天重複簽到不會多算，也不算錯誤。 */
export function checkInToday(db: Db, memberId: string): CheckInResult {
  return db.transaction(() => {
    const before = memberCheckIn(db, memberId);
    if (before.exhausted) throw new HttpError(409, checkInExhaustedMessage, [{ code: "check-in-exhausted", message: checkInExhaustedMessage }]);
    let earned = 0;
    if (!before.checkedToday) {
      const today = displayDate(db);
      const at = wallClock();
      db.prepare("INSERT INTO daily_check_ins (member_id, date, at) VALUES (?, ?, ?)").run(memberId, today, at);
      const total = totalDays(db, memberId);
      if (total % CHECK_IN_DAYS === 0) {
        earned = before.points;
        appendPointTransaction(db, {
          memberId, campaignId: null, sourceKind: CHECK_IN_SOURCE, sourceId: checkInSourceId(memberId, today, total / CHECK_IN_DAYS), delta: earned, at,
        });
      }
    }
    return { checkIn: memberCheckIn(db, memberId), balance: pointBalance(db, memberId), earned };
  }).immediate();
}
