import { Link, useParams } from "react-router-dom";
import type { PointSummary } from "../../shared/points";
import { ticketStatusLabels, type MemberTicket, type TicketStatus } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Badge, ButtonLink, Card, Muted, Row, Stack } from "../ui";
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
      <h1>我的票券</h1>
      {points.data && <PointsBalance balance={points.data.balance} />}
      {tickets.error && <Alert tone="danger">{tickets.error}</Alert>}
      {!tickets.data && !tickets.error && <Muted>載入中…</Muted>}
      {tickets.data?.tickets.length === 0 && <Muted>目前沒有票券。</Muted>}
      {tickets.data?.tickets.map((ticket) => (
        <Card key={ticket.id}>
          <Stack>
            <Row>
              <Link to={`/tickets/${encodeURIComponent(ticket.id)}`}>{ticket.title}</Link>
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
      <Link to="/tickets">返回我的票券</Link>
      {result.error && <Alert tone="danger">{result.error}</Alert>}
      {!ticket && !result.error && <Muted>載入中…</Muted>}
      {ticket && (
        <Card>
          <Stack>
            <h1>{ticket.title}</h1>
            <TicketBadge status={ticket.status} />
            <p>票券編號 <code>{ticket.id}</code></p>
            <p>兌換扣除 {ticket.pointsSpent} 點</p>
            <p>兌換時間 {ticket.at.replace("T", " ")}</p>
            {ticket.expiresOn && <p>有效至 {ticket.expiresOn}（含當日）</p>}
            {ticket.usedAt && ticket.usedStore && (
              <p>已於 {ticket.usedAt.replace("T", " ")} 在 {ticket.usedStore.name} 核銷</p>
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
