import { useState } from "react";
import { demoRedeemStore, type MemberTicket, type TicketUseResult } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Card, Stack } from "../ui";
import { RedeemPanel } from "./RedeemPanel";

/**
 * 模擬門市核銷：按「核銷」展開 QR code，再按「確認核銷」。會員不必選門市，由系統帶入適用門市；
 * 票券能不能核銷仍由伺服器檢查。
 */
export function TicketRedeem({ ticket, startOpen, onChanged }: { ticket: MemberTicket; startOpen: boolean; onChanged: () => void }) {
  const [result, setResult] = useState<TicketUseResult>();
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const store = demoRedeemStore(ticket.stores);

  const confirm = async () => {
    if (!store) return;
    setWorking(true);
    setError("");
    try {
      setResult(await api<TicketUseResult>(`/store/tickets/${encodeURIComponent(ticket.code)}/use`, { method: "POST", body: { storeId: store.id } }));
    } catch (e) {
      setError((e as Error).message);
    }
    setWorking(false);
    onChanged();
  };

  const redeemable = ticket.status === "unused" && !result && store;
  if (!redeemable && !result && !error) return null;
  return (
    <Card>
      <Stack>
        {result && <Alert tone="ok">核銷成功：{result.store.name} 於 {result.usedAt.replace("T", " ")} 完成核銷。</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {redeemable && (
          <RedeemPanel code={ticket.code} codeName="票券編號" storeName={store.name}
            startOpen={startOpen} working={working} onConfirm={() => void confirm()} />
        )}
      </Stack>
    </Card>
  );
}
