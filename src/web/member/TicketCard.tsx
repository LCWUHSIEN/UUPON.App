import { ticketStatusLabels, type MemberTicket, type TicketStatus } from "../../shared/redemption";
import { Badge, ButtonLink, Card, Heading, Muted, Row, Stack } from "../ui";
import { StoreLine } from "./StoreLine";

export const storeRedeemPath = (ticketId: string) => `/store-redeem?ticket=${encodeURIComponent(ticketId)}`;

const ticketTones = { unused: "ok", used: "neutral", expired: "warn" } as const;

export function TicketBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={ticketTones[status]}>{ticketStatusLabels[status]}</Badge>;
}

/** 票券卡：點卡片看票券詳情。已使用或失效的票券弱化顯示。 */
export function TicketCard({ ticket }: { ticket: MemberTicket }) {
  const path = `/tickets/${encodeURIComponent(ticket.id)}`;
  const unused = ticket.status === "unused";
  return (
    <Card to={path} label={ticket.title} testId={`ticket-${ticket.id}`} subdued={!unused}>
      <Stack gap={8}>
        <Row align="between">
          <TicketBadge status={ticket.status} />
          <Muted>{ticket.expiresOn ? `有效至 ${ticket.expiresOn}` : "沒有使用期限"}</Muted>
        </Row>
        <Heading level={3}>{ticket.title}</Heading>
        {unused && <StoreLine stores={ticket.stores} to={path} />}
        {unused && <Row><ButtonLink to={storeRedeemPath(ticket.id)}>前往門市核銷（展示）</ButtonLink></Row>}
      </Stack>
    </Card>
  );
}
