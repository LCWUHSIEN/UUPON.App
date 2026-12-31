import { emptyGiveaway, GIVEAWAY_NAME_MAX, GIVEAWAY_PICKUP_MAX, giveawayOrNull, reviewGiveaway, type Giveaway } from "../../shared/giveaway";
import { Alert, Field, FieldRow, Heading, Input, Muted, Stack, TextArea } from "../ui";

/** 贈品整組選填；三項都清空就是沒有贈品 */
export function GiveawayFields({ value, onChange }: { value: Giveaway | null; onChange: (giveaway: Giveaway | null) => void }) {
  const giveaway = value ?? emptyGiveaway;
  const set = (patch: Partial<Giveaway>) => onChange(giveawayOrNull({ ...giveaway, ...patch }));
  const problems = reviewGiveaway(value);
  return (
    <Stack>
      <Heading level={2}>贈品（選填）</Heading>
      <Muted>沒有贈品就留空；填了其中一項，三項都要填齊。贈品只是給會員看的說明，平台不管理庫存與發放，也不影響發點、名額與預算。</Muted>
      <FieldRow>
        <Field label="贈品名稱">
          <Input value={giveaway.name} maxLength={GIVEAWAY_NAME_MAX} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="贈品數量">
          <Input type="number" value={giveaway.quantity ?? ""} onChange={(e) => set({ quantity: e.target.value === "" ? null : Number(e.target.value) })} />
        </Field>
      </FieldRow>
      <Field label="贈品領取方式">
        <TextArea rows={2} value={giveaway.pickup} maxLength={GIVEAWAY_PICKUP_MAX} placeholder="例如：到適用門市出示完成畫面領取，送完為止"
          onChange={(e) => set({ pickup: e.target.value })} />
      </Field>
      {problems.map(({ code, message }) => <Alert key={code} tone="warn">{message}</Alert>)}
    </Stack>
  );
}
