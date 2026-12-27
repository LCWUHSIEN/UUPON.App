import type { BirthdayGift } from "../../shared/birthday";
import type { MemberTicket } from "../../shared/redemption";
import { api } from "../api";
import { Alert, ButtonLink, Card, Empty, Grid, Heading, Loading, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { CheckInCard } from "./CheckInCard";
import { Interests } from "./Interests";
import { PointsBalance } from "./PointsBalance";
import { TicketCard } from "./TicketCard";

/** 個人：點數餘額與點數紀錄、每日簽到、生日禮（生日當月、還沒領取時）、未使用的票券，再來是全部票券、已完成的任務與興趣設定 */
export function MyPage() {
  const points = useLoad(() => api<{ balance: number }>("/member/points"), []);
  const tickets = useLoad(() => api<{ tickets: MemberTicket[] }>("/member/tickets"), []);
  // 讀取失敗時不顯示，仍可從通知進入
  const gift = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []).data?.gift;
  const unused = tickets.data?.tickets.filter((t) => t.status === "unused") ?? [];
  return (
    <Stack gap={16}>
      <Heading level={1}>個人</Heading>
      {points.error ? <Alert tone="danger">{points.error}</Alert> : <PointsBalance balance={points.data?.balance} />}
      <CheckInCard onEarned={points.reload} />
      {gift && !gift.rejection && (
        <Card testId="birthday-card">
          <Stack gap={4}>
            <Row align="between">
              <Heading level={2}>生日禮</Heading>
              <ButtonLink variant="primary" to="/birthday">領取 {gift.points} 點</ButtonLink>
            </Row>
            <Muted>生日快樂！{gift.expiresOn}（含當日）前可以領取，每年一次。</Muted>
          </Stack>
        </Card>
      )}
      <section aria-labelledby="my-tickets-title">
        <Stack>
          <Heading level={2} id="my-tickets-title">可以使用的票券</Heading>
          {tickets.error && <Alert tone="danger">{tickets.error}</Alert>}
          {!tickets.data && !tickets.error && <Loading />}
          {tickets.data && unused.length === 0 && (
            <Empty title="目前沒有未使用的票券。" action={<ButtonLink to="/rewards">去商城看看</ButtonLink>} />
          )}
          {unused.length > 0 && <Grid>{unused.map((t) => <TicketCard key={t.id} ticket={t} />)}</Grid>}
        </Stack>
      </section>
      <Card to="/tickets" label="我的票券">
        <Stack gap={4}>
          <Heading level={2}>我的票券</Heading>
          <Muted>查看全部票券，包含已使用與失效的。</Muted>
        </Stack>
      </Card>
      <Card to="/tasks/completed" label="已完成的任務">
        <Stack gap={4}>
          <Heading level={2}>已完成的任務</Heading>
          <Muted>查看完成時間與取得的點數。</Muted>
        </Stack>
      </Card>
      <section aria-labelledby="interests-title">
        <Stack>
          <Heading level={2} id="interests-title">興趣設定</Heading>
          <Interests />
        </Stack>
      </section>
    </Stack>
  );
}
