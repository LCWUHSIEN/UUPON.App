import { ticketStatusLabels, type MemberTicket, type TicketStatus } from "../../shared/redemption";
import { Badge, ButtonLink, Card, Heading, Muted, Row, Stack } from "../ui";
import { StoreLine } from "./StoreLine";

/** 票券頁，並直接展開核銷用的 QR code */
const redeemPath = (id: string) => `/tickets/${encodeURIComponent(id)}?redeem=1`;

const ticketTones = { unused: "ok", gifting: "info", used: "neutral", expired: "warn" } as const;

export function TicketBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={ticketTones[status]}>{ticketStatusLabels[status]}</Badge>;
}

/** 票券卡：點卡片看票券詳情。已使用或失效的票券弱化顯示。 */
export function TicketCard({ ticket }: { ticket: MemberTicket }) {
  const path = `/tickets/${encodeURIComponent(ticket.id)}`;
  const unused = ticket.status === "unused";
  return (
    <Card to={path} label={ticket.title} testId={`ticket-${ticket.id}`} subdued={!unused && ticket.status !== "gifting"}>
      <Stack gap={8}>
        <Row align="between">
          <TicketBadge status={ticket.status} />
          <Muted>{ticket.expiresOn ? `有效至 ${ticket.expiresOn}` : "沒有使用期限"}</Muted>
        </Row>
        <Heading level={3}>{ticket.title}</Heading>
        {ticket.received && <Muted>{ticket.received.from}送的票券</Muted>}
        {ticket.gift && <Muted>等待好友領取，連結有效至 {ticket.gift.expiresAt.replace("T", " ")}</Muted>}
        {unused && <StoreLine stores={ticket.stores} to={path} />}
        {unused && <Row><ButtonLink to={redeemPath(ticket.id)}>核銷</ButtonLink></Row>}
      </Stack>
    </Card>
  );
}
