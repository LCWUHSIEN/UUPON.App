import { useParams } from "react-router-dom";
import type { PointSummary } from "../../shared/points";
import { ticketStatusLabels, type MemberTicket, type TicketStatus } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Badge, ButtonLink, Card, Heading, Muted, Row, Stack, Text, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { PointsBalance } from "./PointsBalance";
import { RedemptionLocations } from "./RedemptionCatalog";

const storeRedeemPath = (ticketId: string) => `/store-redeem?ticket=${encodeURIComponent(ticketId)}`;

const ticketTones = { unused: "ok", used: "neutral", expired: "warn" } as const;

function TicketBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={ticketTones[status]}>{ticketStatusLabels[status]}</Badge>;
}

export function TicketsPage() {
  const tickets = useLoad(() => api<{ tickets: MemberTicket[] }>("/member/tickets"), []);
  const points = useLoad(() => api<PointSummary>("/member/points"), []);
  return (
    <Stack gap={16}>
      <TextLink to="/me">← 我的</TextLink>
      <Heading level={1}>我的票券</Heading>
      {points.data && <PointsBalance balance={points.data.balance} />}
      {tickets.error && <Alert tone="danger">{tickets.error}</Alert>}
      {!tickets.data && !tickets.error && <Muted>載入中…</Muted>}
      {tickets.data?.tickets.length === 0 && <Muted>目前沒有票券。</Muted>}
      {tickets.data?.tickets.map((ticket) => (
        <Card key={ticket.id}>
          <Stack>
            <Row>
              <TextLink to={`/tickets/${encodeURIComponent(ticket.id)}`}>{ticket.title}</TextLink>
              <TicketBadge status={ticket.status} />
            </Row>
            <RedemptionLocations brand={ticket.brand} stores={ticket.stores} />
            {ticket.status === "unused" && <ButtonLink to={storeRedeemPath(ticket.id)}>前往門市核銷（展示）</ButtonLink>}
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}

function TicketDetailView({ id }: { id: string }) {
  const result = useLoad(() => api<{ ticket: MemberTicket }>(`/member/tickets/${encodeURIComponent(id)}`), [id]);
  const ticket = result.data?.ticket;
  return (
    <Stack gap={16}>
      <TextLink to="/tickets">返回我的票券</TextLink>
      {result.error && <Alert tone="danger">{result.error}</Alert>}
      {!ticket && !result.error && <Muted>載入中…</Muted>}
      {ticket && (
        <Card>
          <Stack>
            <Heading level={1}>{ticket.title}</Heading>
            <TicketBadge status={ticket.status} />
            <Text>票券編號 <code>{ticket.id}</code></Text>
            <Text>兌換扣除 {ticket.pointsSpent} 點</Text>
            <Text>兌換時間 {ticket.at.replace("T", " ")}</Text>
            {ticket.expiresOn && <Text>有效至 {ticket.expiresOn}（含當日）</Text>}
            {ticket.usedAt && ticket.usedStore && (
              <Text>已於 {ticket.usedAt.replace("T", " ")} 在 {ticket.usedStore.name} 核銷</Text>
            )}
            <RedemptionLocations brand={ticket.brand} stores={ticket.stores} />
            {ticket.status === "unused" && (
              <ButtonLink to={storeRedeemPath(ticket.id)}>前往門市核銷（展示）</ButtonLink>
            )}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}

export function TicketDetail() {
  const { id } = useParams();
  return id ? <TicketDetailView key={id} id={id} /> : <Alert tone="danger">找不到票券。</Alert>;
}
