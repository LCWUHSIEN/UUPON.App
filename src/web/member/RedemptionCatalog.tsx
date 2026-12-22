import { useState, type ReactNode } from "react";
import { redemptionKindLabels, type RedemptionItem } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Badge, Button, ButtonLink, Card, Grid, Heading, Loading, Muted, Points, Row, Stack, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { PointsBalance } from "./PointsBalance";
import { StoreLine } from "./StoreLine";
import { useRedemption } from "./useRedemption";

type LocationLinks = Pick<RedemptionItem, "brand" | "stores">;

export function RedemptionLocations({ brand, stores }: LocationLinks) {
  return (
    <Stack gap={6}>
      <TextLink to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</TextLink>
      <Row>
        <span>適用門市</span>
        {stores.map((store) => <TextLink key={store.id} to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</TextLink>)}
      </Row>
    </Stack>
  );
}

/** 兌換項目的共同內容：先看種類與所需點數，再看名稱、品牌與適用門市 */
function RedemptionSummary({ item, title }: { item: RedemptionItem; title: ReactNode }) {
  return (
    <>
      <Stack gap={4}>
        <Row align="between">
          <Badge>{redemptionKindLabels[item.kind]}</Badge>
          <Points>{item.pointCost} 點</Points>
        </Row>
        {title}
      </Stack>
      <Row><TextLink to={`/brands/${encodeURIComponent(item.brand.id)}`}>{item.brand.name}</TextLink></Row>
      <StoreLine stores={item.stores} to={`/rewards/${encodeURIComponent(item.id)}/stores`} />
    </>
  );
}

/** 首頁精選兌換項目：點卡片到兌換確認頁 */
export function RedemptionInfoCard({ item }: { item: RedemptionItem }) {
  return (
    <Card to={`/rewards/${encodeURIComponent(item.id)}`} label={item.title}>
      <Stack gap={8}>
        <RedemptionSummary item={item} title={<Heading level={3}>{item.title}</Heading>} />
      </Stack>
    </Card>
  );
}

/** 商城卡片：可以直接兌換，先問一次確定再扣點。quote 重新載入時同時更新所需點數與點數餘額。 */
export function RedemptionCard({ item, balance, quote }: {
  item: RedemptionItem;
  balance: number | undefined;
  quote: { data: unknown; error: string | null; reload: () => void };
}) {
  const [confirming, setConfirming] = useState(false);
  const redemption = useRedemption({ id: item.id, pointCost: item.pointCost, balance, quote });
  const { pending, receipt, error, working, shortfall, blocked, storageAvailable } = redemption;
  const confirm = async () => {
    await redemption.confirm();
    setConfirming(false);
  };
  return (
    <Card testId={`redemption-${item.id}`}>
      <Stack gap={8}>
        <RedemptionSummary item={item} title={<Heading level={2}><TextLink to={`/rewards/${encodeURIComponent(item.id)}`}>{item.title}</TextLink></Heading>} />
        {!storageAvailable && <Alert tone="danger">此分頁無法保存兌換請求，請確認瀏覽器允許此分頁儲存資料。</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {receipt ? (
          <Stack gap={8}>
            <Alert tone="ok">兌換成功，已扣除 {receipt.pointsSpent} 點。</Alert>
            <Row align="end"><ButtonLink to={`/tickets/${encodeURIComponent(receipt.ticketId)}`}>查看票券</ButtonLink></Row>
          </Stack>
        ) : pending ? (
          <Row align="end">
            <Button variant="primary" size="lg" disabled={blocked} onClick={confirm}>{working ? "兌換處理中…" : "重試原兌換請求"}</Button>
          </Row>
        ) : confirming ? (
          <Stack gap={8}>
            <Row align="end"><strong>確定用 {item.pointCost} 點兌換？</strong></Row>
            <Row align="end">
              <Button disabled={working} onClick={() => setConfirming(false)}>取消</Button>
              <Button variant="primary" size="lg" disabled={blocked} onClick={confirm}>{working ? "兌換處理中…" : "確認兌換"}</Button>
            </Row>
          </Stack>
        ) : (
          <Row align="end">
            {shortfall > 0 && <><Muted>還差 {shortfall} 點</Muted><TextLink to="/surveys">去做任務賺點數</TextLink></>}
            <Button variant="primary" size="lg" disabled={blocked} onClick={() => setConfirming(true)}>兌換</Button>
          </Row>
        )}
      </Stack>
    </Card>
  );
}

export function RedemptionCatalog() {
  const catalog = useLoad(() => api<{ items: RedemptionItem[] }>("/member/redemption-items"), []);
  const points = useLoad(() => api<{ balance: number }>("/member/points"), []);
  // 兌換後或被拒時，所需點數與點數餘額一起重新讀取；以商城清單判斷是否已取得新的所需點數
  const quote = {
    data: catalog.data,
    error: catalog.error ?? points.error,
    reload: () => {
      catalog.reload();
      points.reload();
    },
  };
  return (
    <Stack gap={16}>
      <Heading level={1}>兌點商城</Heading>
      {!points.error && <PointsBalance balance={points.data?.balance} />}
      {points.error && <Alert tone="danger">{points.error}</Alert>}
      {catalog.error && <Alert tone="danger">{catalog.error}</Alert>}
      {!catalog.data && !catalog.error && <Loading />}
      {catalog.data?.items.length === 0 && <Muted>目前沒有可兌換的項目。</Muted>}
      {catalog.data && catalog.data.items.length > 0 && (
        <Grid>
          {catalog.data.items.map((item) => (
            <RedemptionCard key={item.id} item={item} balance={points.data?.balance} quote={quote} />
          ))}
        </Grid>
      )}
    </Stack>
  );
}
