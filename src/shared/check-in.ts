/** 每日簽到（ADR 0026）：平台固定任務，不隸屬活動。集滿一輪發一次點，再開始下一輪。日期以展示時間判斷。 */
export const CHECK_IN_SOURCE = "check-in";
/** 一輪要簽到幾天，不必連續 */
export const CHECK_IN_DAYS = 7;
export const CHECK_IN_POINTS = 20;
/** 每月全部會員合計的發點次數上限，預算上限是次數乘以點數（示範用的數字） */
export const CHECK_IN_MONTHLY_QUOTA = 1000;

export const checkInExhaustedMessage = "這個月的簽到獎勵已經發完，下個月再簽到就能集滿，已經簽到的天數會保留。";

export interface CheckIn {
  requiredDays: number;
  points: number;
  /** 這一輪已簽到幾天；集滿的當天顯示滿格，隔天起重新計算 */
  days: number;
  checkedToday: boolean;
  /** 再簽到一次就集滿，但這個月的獎勵已發完，所以先不能簽到 */
  exhausted: boolean;
}

export interface CheckInResult {
  checkIn: CheckIn;
  balance: number;
  /** 這次簽到取得的點數；還沒集滿是 0 */
  earned: number;
}

/** total 是這位會員累計簽到的天數；issued 是這個月全部會員已發出的次數 */
export function checkInStatus(total: number, checkedToday: boolean, issued: number): CheckIn {
  const rest = total % CHECK_IN_DAYS;
  const days = checkedToday && rest === 0 ? CHECK_IN_DAYS : rest;
  return {
    requiredDays: CHECK_IN_DAYS, points: CHECK_IN_POINTS, days, checkedToday,
    exhausted: !checkedToday && days === CHECK_IN_DAYS - 1 && issued >= CHECK_IN_MONTHLY_QUOTA,
  };
}

/** 每位會員每一輪一筆，用來防止重複發點；月份用來計算每月的發點次數 */
export const checkInSourceId = (memberId: string, today: string, round: number | "%") => `${memberId}:${today.slice(0, 7)}:${round}`;
