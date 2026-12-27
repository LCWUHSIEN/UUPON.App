import { Muted, Stack, Text } from "../ui";

/** #58：明確區分尚未核銷的預告與成功核銷的展示資格；不提供領取或折抵交易操作。 */
export function MerchantBonus({ offer, unlocked = false }: { offer: string; unlocked?: boolean }) {
  return (
    <Stack gap={4}>
      <Text strong>{unlocked ? "商家加碼已解鎖（展示）" : "核銷後可享商家加碼（展示）"}</Text>
      <Text>{offer}</Text>
      <Muted>僅展示當次核銷的優惠條件，不產生實際折扣、交易或新票券。</Muted>
    </Stack>
  );
}
