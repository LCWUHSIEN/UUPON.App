import { useState } from "react";
import { demoRedeemStore, type MemberTicket, type TicketUseResult } from "../../shared/redemption";
import { qrModules } from "../../shared/qr";
import { api } from "../api";
import { Alert, Button, Card, Muted, QrCode, Stack } from "../ui";

/**
 * 模擬門市核銷：按「核銷」展開 QR code，再按「確認核銷」。會員不必選門市，由系統帶入適用門市；
 * 票券能不能核銷仍由伺服器檢查。
 */
export function TicketRedeem({ ticket, startOpen, onChanged }: { ticket: MemberTicket; startOpen: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(startOpen);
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
        {redeemable && !open && <Button variant="primary" expanded={false} onClick={() => setOpen(true)}>核銷</Button>}
        {redeemable && open && (
          <>
            <QrCode modules={qrModules(ticket.code)} label={`票券編號 ${ticket.code} 的 QR code`} />
            <Button variant="primary" disabled={working} onClick={confirm}>{working ? "核銷處理中…" : "確認核銷"}</Button>
            <Button expanded onClick={() => setOpen(false)}>收起 QR code</Button>
            <Muted>請向門市人員出示 QR code。模擬門市：{store.name}，只驗證流程，不連接真實 POS。</Muted>
          </>
        )}
      </Stack>
    </Card>
  );
}
