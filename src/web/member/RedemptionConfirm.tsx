import { useParams } from "react-router-dom";
import { demoMerchantBonus, type RedemptionItem } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Button, ButtonLink, Card, Heading, Loading, Muted, Points, Row, Stack, Text, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { MerchantBonus } from "./MerchantBonus";
import { RedemptionLocations } from "./RedemptionCatalog";
import { useRedemption } from "./useRedemption";

function ConfirmItem({ id }: { id: string }) {
  const quote = useLoad(() => api<{ item: RedemptionItem; balance: number }>(`/member/redemption-items/${encodeURIComponent(id)}`), [id]);
  const item = quote.data?.item;
  const merchantBonus = item ? demoMerchantBonus(item.id) : null;
  const { pending, receipt, error, working, shortfall, blocked, confirm, storageAvailable } = useRedemption({
    id, pointCost: item?.pointCost, balance: quote.data?.balance, quote,
  });

  return (
    <Stack gap={16}>
      <TextLink to="/rewards">返回兌點商城</TextLink>
      <Heading level={1}>{item?.title ?? "兌換確認"}</Heading>
      {quote.error && !pending && !receipt && <Alert tone="danger">{quote.error}</Alert>}
      {!quote.data && !quote.error && !pending && <Loading />}
      {!storageAvailable && <Alert tone="danger">此分頁無法保存兌換請求。</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {receipt ? (
        <Card>
          <Stack>
            <Alert tone="ok">兌換成功，已扣除 {receipt.pointsSpent} 點。</Alert>
            <Text>點數餘額 {receipt.balance} 點</Text>
            <ButtonLink to={`/tickets/${encodeURIComponent(receipt.ticketId)}`}>查看票券</ButtonLink>
          </Stack>
        </Card>
      ) : (item || pending) && (
        <Card>
          <Stack>
            <Text>所需點數 <Points size="lg">{pending?.expectedPoints ?? item?.pointCost} 點</Points></Text>
            {quote.data && <Text>點數餘額 {quote.data.balance} 點</Text>}
            {item && <RedemptionLocations brand={item.brand} stores={item.stores} />}
            {item?.expiresOn && <Text>票券有效至 {item.expiresOn}（含當日）</Text>}
            {merchantBonus && <MerchantBonus offer={merchantBonus} />}
            {pending && <Muted>原兌換請求已保存於此分頁。</Muted>}
            {shortfall > 0 && (
              <Row>
                <strong>還差 {shortfall} 點</strong>
                <TextLink to="/surveys">去做任務賺點數</TextLink>
              </Row>
            )}
            <Button variant="primary" disabled={blocked} onClick={confirm}>
              {working ? "兌換處理中…" : pending ? "重試原兌換請求" : "確認兌換"}
            </Button>
          </Stack>
        </Card>
      )}
    </Stack>
  );
}

export function RedemptionConfirm() {
  const { id } = useParams();
  return id ? <ConfirmItem key={id} id={id} /> : <Alert tone="danger">找不到兌換項目。</Alert>;
}
