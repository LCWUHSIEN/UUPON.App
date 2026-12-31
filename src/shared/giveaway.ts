/** 活動的贈品資訊：只是給會員看的說明，不影響發點、名額與預算。和好友贈券（gift.ts）無關。 */
export interface Giveaway {
  name: string;
  quantity: number | null;
  /** 領取方式 */
  pickup: string;
}

export const GIVEAWAY_NAME_MAX = 60;
export const GIVEAWAY_PICKUP_MAX = 200;

export const emptyGiveaway: Giveaway = { name: "", quantity: null, pickup: "" };

/** 三項都沒填就是沒有贈品 */
export const giveawayOrNull = (g: Giveaway): Giveaway | null =>
  g.name.trim() === "" && g.quantity === null && g.pickup.trim() === "" ? null : g;

/** 整組選填，但填了其中一項就要填齊。編輯時的提示與審核規則共用。 */
export function reviewGiveaway(giveaway: Giveaway | null): { code: string; message: string }[] {
  if (!giveaway || !giveawayOrNull(giveaway)) return [];
  const { name, quantity, pickup } = giveaway;
  const missing = [
    ...(name.trim() === "" ? ["贈品名稱"] : []),
    ...(quantity === null ? ["數量"] : []),
    ...(pickup.trim() === "" ? ["領取方式"] : []),
  ];
  return [
    ...(missing.length > 0 ? [{ code: "giveaway-incomplete", message: `贈品資訊要填齊，還缺少：${missing.join("、")}` }] : []),
    ...(quantity !== null && (!Number.isInteger(quantity) || quantity < 1)
      ? [{ code: "giveaway-quantity", message: "贈品數量必須是正整數" }] : []),
  ];
}

/** 贈品名稱與數量，例如「隨行杯，共 100 份」；還沒填的項目略過 */
export const giveawayText = ({ name, quantity }: Giveaway): string =>
  [name.trim(), quantity === null ? "" : `共 ${quantity} 份`].filter(Boolean).join("，");
