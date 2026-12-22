import { FitLine, Muted, TextLink } from "../ui";

/** 適用門市：一行放得下就直接列出；放不下時改成連結，清單寫在適用門市頁。 */
export function StoreLine({ stores, to }: { stores: { id: string; name: string }[]; to: string }) {
  return (
    <FitLine fallback={<TextLink to={to}>適用門市（{stores.length} 間）</TextLink>}>
      <Muted>適用門市：</Muted>
      {stores.map((s) => <TextLink key={s.id} to={`/stores/${encodeURIComponent(s.id)}`}>{s.name}</TextLink>)}
    </FitLine>
  );
}
