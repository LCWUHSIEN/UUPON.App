import { useParams, useSearchParams } from "react-router-dom";
import type { SentGift } from "../../shared/gift";
import type { PointSummary } from "../../shared/points";
import { merchantBonusForTicket, type MemberTicket } from "../../shared/redemption";
import { api } from "../api";
import { Alert, BackLink, ButtonLink, Card, CardList, Empty, Fact, Facts, Grid, Heading, Loading, Muted, Stack, Text, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { MerchantBonus } from "./MerchantBonus";
import { TicketGift } from "./TicketGift";
import { PointsBalance } from "./PointsBalance";
import { TicketBadge, TicketCard } from "./TicketCard";
import { TicketRedeem } from "./TicketRedeem";

export function TicketsPage() {
  const tickets = useLoad(() => api<{ tickets: MemberTicket[] }>("/member/tickets"), []);
  const points = useLoad(() => api<PointSummary>("/member/points"), []);
  const sent = useLoad(() => api<{ gifts: SentGift[] }>("/member/sent-gifts"), []);
  const all = tickets.data?.tickets ?? [];
  const unused = all.filter((t) => t.status === "unused");
  const gifting = all.filter((t) => t.status === "gifting");
  const past = all.filter((t) => t.status === "used" || t.status === "expired");
  return (
    <Stack gap={16}>
      <BackLink to="/me">返回個人</BackLink>
      <Heading level={1}>我的票券</Heading>
      {!points.error && <PointsBalance balance={points.data?.balance} />}
      {tickets.error && <Alert tone="danger">{tickets.error}</Alert>}
      {!tickets.data && !tickets.error && <Loading />}
      {tickets.data && all.length === 0 && (
        <Empty title="目前沒有票券。" description="用點數兌換後，票券會出現在這裡。" action={<ButtonLink to="/rewards">去商城看看</ButtonLink>} />
      )}
      {unused.length > 0 && (
        <section aria-labelledby="unused-title">
          <Stack>
            <Heading level={2} id="unused-title">可以使用的票券</Heading>
            <Grid>{unused.map((t) => <TicketCard key={t.id} ticket={t} />)}</Grid>
          </Stack>
        </section>
      )}
      {gifting.length > 0 && (
        <section aria-labelledby="gifting-title">
          <Stack>
            <Heading level={2} id="gifting-title">贈送中的票券</Heading>
            <Grid>{gifting.map((t) => <TicketCard key={t.id} ticket={t} />)}</Grid>
          </Stack>
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past-title">
          <Stack>
            <Heading level={2} id="past-title">已使用或失效的票券</Heading>
            <Grid>{past.map((t) => <TicketCard key={t.id} ticket={t} />)}</Grid>
          </Stack>
        </section>
      )}
      {sent.error && <Alert tone="danger">{sent.error}</Alert>}
      {sent.data && sent.data.gifts.length > 0 && (
        <section aria-labelledby="sent-title">
          <Stack>
            <Heading level={2} id="sent-title">已送出的票券</Heading>
            <Grid>
              {sent.data.gifts.map((g) => (
                <Card key={g.id} testId={`sent-${g.id}`}>
                  <Stack gap={4}>
                    <Heading level={3}>{g.title}</Heading>
                    <Muted>{g.brandName}</Muted>
                    <Text>{g.to}已在 {g.claimedAt.replace("T", " ")} 領取</Text>
                  </Stack>
                </Card>
              ))}
            </Grid>
          </Stack>
        </section>
      )}
    </Stack>
  );
}

function TicketDetailView({ id }: { id: string }) {
  const result = useLoad(() => api<{ ticket: MemberTicket }>(`/member/tickets/${encodeURIComponent(id)}`), [id]);
  const [params] = useSearchParams();
  const ticket = result.data?.ticket;
  const merchantBonus = ticket ? merchantBonusForTicket(ticket) : null;
  return (
    <Stack gap={16}>
      <BackLink to="/tickets">返回我的票券</BackLink>
      {result.error && <Alert tone="danger">{result.error}</Alert>}
      {!ticket && !result.error && <Loading />}
      {ticket && (
        <>
          <Card>
            <Stack>
              <TicketBadge status={ticket.status} />
              <Heading level={1}>{ticket.title}</Heading>
              {ticket.expiresOn && <Text strong>有效至 {ticket.expiresOn}（含當日）</Text>}
              {ticket.received && <Text>{ticket.received.from}送的票券{ticket.received.message && `：「${ticket.received.message}」`}</Text>}
              <Text strong>票券編號 <code>{ticket.code}</code></Text>
            </Stack>
          </Card>
          <TicketRedeem ticket={ticket} startOpen={params.get("redeem") !== null} onChanged={result.reload} />
          {merchantBonus && <Card><MerchantBonus {...merchantBonus} /></Card>}
          <TicketGift ticket={ticket} onChanged={result.reload} />
          <section aria-labelledby="ticket-stores">
            <Stack>
              <Heading level={2} id="ticket-stores">適用門市</Heading>
              <Text>點門市可以看營業狀態、地址與 Google 地圖導航。</Text>
              <CardList>{ticket.stores.map((s) => (
                <Card key={s.id} to={`/stores/${encodeURIComponent(s.id)}`} label={s.name}>
                  <strong>{s.name}</strong>
                </Card>
              ))}</CardList>
            </Stack>
          </section>
          <Card>
            <Facts>
              <Fact label="品牌"><TextLink to={`/brands/${encodeURIComponent(ticket.brand.id)}`}>{ticket.brand.name}</TextLink></Fact>
              {ticket.pointsSpent !== null && <Fact label="兌換扣除">{ticket.pointsSpent} 點</Fact>}
              <Fact label={ticket.received ? "領取時間" : "兌換時間"}>{ticket.at.replace("T", " ")}</Fact>
              {ticket.usedAt && ticket.usedStore && (
                <Fact label="核銷紀錄">{ticket.usedAt.replace("T", " ")} 在 {ticket.usedStore.name} 核銷</Fact>
              )}
            </Facts>
          </Card>
        </>
      )}
    </Stack>
  );
}

export function TicketDetail() {
  const { id } = useParams();
  return id ? <TicketDetailView key={id} id={id} /> : <Alert tone="danger">找不到票券。</Alert>;
}
