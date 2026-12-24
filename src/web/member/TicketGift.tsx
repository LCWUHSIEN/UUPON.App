import { useState } from "react";
import { GIFT_LINK_DAYS, GIFT_MESSAGE_MAX } from "../../shared/gift";
import type { MemberTicket } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Button, Card, Field, Heading, Modal, Muted, Row, Stack, Text, TextArea } from "../ui";

/** 票券頁的「送給好友」：建立、分享與收回贈送連結 */
export function TicketGift({ ticket, onChanged }: { ticket: MemberTicket; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const path = `/member/tickets/${encodeURIComponent(ticket.id)}/gift`;

  const run = async (request: () => Promise<unknown>) => {
    setWorking(true);
    setError("");
    try {
      await request();
      setAsking(false);
      setCopied(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  if (ticket.gift) {
    const link = `${window.location.origin}/gifts/${ticket.gift.token}`;
    const copy = () => {
      // 不是 HTTPS 也不是本機時，瀏覽器不提供剪貼簿
      if (!navigator.clipboard) return setCopied("failed");
      navigator.clipboard.writeText(link).then(() => setCopied("ok"), () => setCopied("failed"));
    };
    // 使用者關掉分享選單也會丟出錯誤，不必提示
    const share = () => void navigator.share({ title: `送你一張${ticket.title}`, text: ticket.gift?.message, url: link }).catch(() => {});
    return (
      <Card testId="ticket-gift">
        <Stack>
          <Heading level={2}>等待好友領取</Heading>
          <Text>把下面的連結傳給好友。第一位打開並領取的會員會得到這張票券。</Text>
          <Text><code>{link}</code></Text>
          <Muted>連結有效至 {ticket.gift.expiresAt.replace("T", " ")}。沒有人領取時，票券會自動恢復為可以使用。</Muted>
          {ticket.gift.message && <Muted>祝福：「{ticket.gift.message}」</Muted>}
          <Row>
            <Button variant="primary" onClick={copy}>複製連結</Button>
            {"share" in navigator && <Button onClick={share}>分享</Button>}
            <Button disabled={working} onClick={() => void run(() => api(path, { method: "DELETE" }))}>收回</Button>
          </Row>
          {copied === "ok" && <Alert tone="ok">已複製連結。</Alert>}
          {copied === "failed" && <Alert tone="warn">無法自動複製，請長按或選取上面的連結來複製。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
        </Stack>
      </Card>
    );
  }

  if (ticket.status !== "unused") return null;
  if (ticket.received) return <Muted>好友送的票券不能再轉送。</Muted>;
  return (
    <>
      <Row><Button onClick={() => { setError(""); setAsking(true); }}>送給好友</Button></Row>
      <Modal title="送給好友" isOpen={asking} busy={working} onClose={() => setAsking(false)}>
        <Text strong>{ticket.title}</Text>
        <Text>會產生一個 {GIFT_LINK_DAYS} 天內有效的連結。好友領取前可以收回，領取後不能取消，點數也不會退回。</Text>
        <Field label="祝福（選填）">
          <TextArea value={message} rows={2} maxLength={GIFT_MESSAGE_MAX} placeholder="例如：辛苦了，請你喝咖啡！" onChange={(e) => setMessage(e.target.value)} />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Row>
          <Button variant="primary" disabled={working} onClick={() => void run(() => api(path, { method: "POST", body: { message } }))}>產生贈送連結</Button>
          <Button disabled={working} onClick={() => setAsking(false)}>取消</Button>
        </Row>
      </Modal>
    </>
  );
}
