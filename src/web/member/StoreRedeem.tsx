import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { TicketUseResult } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Button, Card, Field, Heading, Input, Muted, Select, Stack, TextLink } from "../ui";
import { MerchantBonus } from "./MerchantBonus";
import { useLoad } from "../useLoad";

interface StoreOption { id: string; name: string; brandName: string }

/** 展示用的門市核銷畫面：核銷人員選擇本門市，輸入會員出示的票券編號。 */
export function StoreRedeem() {
  const [params] = useSearchParams();
  const stores = useLoad(() => api<{ stores: StoreOption[] }>("/store/stores"), []);
  const [storeId, setStoreId] = useState(params.get("store") ?? "");
  const [ticketId, setTicketId] = useState(params.get("ticket") ?? "");
  const [result, setResult] = useState<TicketUseResult>();
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const clearFeedback = () => {
    setResult(undefined);
    setError("");
  };

  const submit = async () => {
    setWorking(true);
    clearFeedback();
    try {
      setResult(await api<TicketUseResult>(`/store/tickets/${encodeURIComponent(ticketId.trim())}/use`, {
        method: "POST", body: { storeId },
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <Stack gap={16}>
      <Heading level={1}>門市核銷（展示）</Heading>
      <Muted>模擬門市核銷人員的操作，只驗證流程，不連接真實 POS。</Muted>
      {stores.error && <Alert tone="danger">{stores.error}</Alert>}
      <Card>
        <Stack>
          <Field label="本門市">
            <Select
              disabled={working}
              value={storeId}
              onChange={(e) => { clearFeedback(); setStoreId(e.target.value); }}
              placeholder="請選擇門市"
              options={(stores.data?.stores ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </Field>
          <Field label="票券編號">
            <Input disabled={working} value={ticketId} onChange={(e) => { clearFeedback(); setTicketId(e.target.value); }} />
          </Field>
          <Button variant="primary" disabled={working || !storeId || !ticketId.trim()} onClick={submit}>確認核銷</Button>
        </Stack>
      </Card>
      {error && <Alert tone="danger">{error}</Alert>}
      {result && (
        <Alert tone="ok">核銷成功：{result.store.name} 於 {result.usedAt.replace("T", " ")} 完成核銷。</Alert>
      )}
      {result?.merchantBonus && <Card><MerchantBonus offer={result.merchantBonus} unlocked /></Card>}
      <TextLink to="/tickets">返回我的票券</TextLink>
    </Stack>
  );
}
