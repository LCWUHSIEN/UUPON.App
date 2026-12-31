import type { BirthdayGift } from "../../shared/birthday";
import type { CheckIn, CheckInResult } from "../../shared/check-in";
import { readyRewards, type ReadyReward } from "../../shared/ready-rewards";
import { api } from "../api";
import { useLoad } from "../useLoad";

type Kind = ReadyReward["kind"];

/** 每一項的文字；首頁、「個人」與點數不足時共用 */
export const readyRewardText: Record<Kind, { title: string; action: string; working: string; verb: string }> = {
  "birthday-gift": { title: "生日禮", action: "領取", working: "領取中…", verb: "領生日禮" },
  "check-in": { title: "每日簽到", action: "簽到", working: "簽到中…", verb: "完成簽到" },
};

/** 直接領取一項，回傳給會員看的結果；能不能領取由伺服器檢查 */
export async function claimReadyReward(kind: Kind): Promise<string> {
  if (kind === "birthday-gift") {
    const { gift } = await api<{ gift: BirthdayGift }>("/member/birthday-gift/claim", { method: "POST" });
    return `已領取生日禮，取得 ${gift.points} 點。`;
  }
  const { earned } = await api<CheckInResult>("/member/check-in", { method: "POST" });
  return earned > 0 ? `簽到集滿，取得 ${earned} 點。` : "今天已簽到。";
}

/** 生日禮與每日簽到的目前狀態。讀取失敗時當作沒有，不影響頁面其他內容 */
export function useCheckInAndGift() {
  const gift = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []);
  const checkIn = useLoad(() => api<{ checkIn: CheckIn }>("/member/check-in"), []);
  return {
    gift: gift.data?.gift,
    checkIn: checkIn.data?.checkIn,
    reload: () => { gift.reload(); checkIn.reload(); },
  };
}

/** 做一個動作就能拿到的點數，點數不足時用來引導 */
export function useReadyRewards() {
  const { gift, checkIn, reload } = useCheckInAndGift();
  return { ...readyRewards(gift, checkIn), reload };
}
