import { useState, type ReactNode } from "react";
import { redemptionKindLabels, type RedemptionItem } from "../../shared/redemption";
import { api } from "../api";
import {
  Alert, BrandMark, Button, ButtonLink, Heading, ItemCard, Loading, Modal, Muted, Points, Row, Stack, Text, TextLink, Tile, TileGrid,
} from "../ui";
import { useLoad } from "../useLoad";
import { PointsBalance } from "./PointsBalance";
import { brandLogo, itemImage, itemName } from "./redemptionImage";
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

/** 兌換項目的卡片內容；按鈕由使用的頁面決定 */
function RedemptionTile({ item, headingLevel, action }: { item: RedemptionItem; headingLevel: 2 | 3; action: ReactNode }) {
  return (
    <ItemCard to={`/rewards/${encodeURIComponent(item.id)}`} label={item.title} headingLevel={headingLevel}
      image={itemImage(item.id)} tag={redemptionKindLabels[item.kind]} title={itemName(item)}
      brand={<BrandMark logo={brandLogo(item.brand.id)} name={item.brand.name} />}
      points={<Points>{item.pointCost} 點</Points>} action={action} />
  );
}

/** 首頁精選兌換項目：到商品頁確認後兌換 */
export function RedemptionInfoCard({ item }: { item: RedemptionItem }) {
  return <RedemptionTile item={item} headingLevel={3}
    action={<ButtonLink variant="primary" to={`/rewards/${encodeURIComponent(item.id)}`}>兌換</ButtonLink>} />;
}

/** 商城卡片：按兌換後在對話框確認一次再扣點，過程與結果都在對話框裡，卡片大小不變。quote 重新載入時同時更新所需點數與點數餘額。 */
export function RedemptionCard({ item, balance, quote }: {
  item: RedemptionItem;
  balance: number | undefined;
  quote: { data: unknown; error: string | null; reload: () => void };
}) {
  const [open, setOpen] = useState(false);
  const redemption = useRedemption({ id: item.id, pointCost: item.pointCost, balance, quote });
  const { pending, receipt, error, working, shortfall, blocked, storageAvailable } = redemption;
  const start = () => {
    redemption.reset();
    setOpen(true);
  };
  const short = `還差 ${shortfall} 點`;
  return (
    <Tile testId={`redemption-${item.id}`}>
      <RedemptionTile item={item} headingLevel={2} action={shortfall > 0
        ? <Button disabled name={`${short}，無法兌換`}>{short}</Button>
        : <Button variant="primary" disabled={blocked && storageAvailable} onClick={start}>{pending ? "重試兌換" : "兌換"}</Button>} />
      <Modal title={item.title} isOpen={open} busy={working} onClose={() => setOpen(false)}>
        {!storageAvailable && <Alert tone="danger">此分頁無法保存兌換請求，請確認瀏覽器允許此分頁儲存資料。</Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
        {receipt ? (
          <>
            <Alert tone="ok">兌換成功，已扣除 {receipt.pointsSpent} 點。</Alert>
            <Row align="end">
              <Button onClick={() => setOpen(false)}>繼續逛</Button>
              <ButtonLink variant="primary" to={`/tickets/${encodeURIComponent(receipt.ticketId)}`}>查看票券</ButtonLink>
            </Row>
          </>
        ) : (
          <>
            {pending
              ? <Text>原兌換請求已保存於此分頁，重試不會重複扣點。</Text>
              : shortfall > 0
                ? <Row><strong>{short}</strong><TextLink to="/surveys">去做任務賺點數</TextLink></Row>
                : <Text strong>確定用 {item.pointCost} 點兌換？</Text>}
            <Row align="end">
              <Button disabled={working} onClick={() => setOpen(false)}>取消</Button>
              <Button variant="primary" disabled={blocked} onClick={redemption.confirm}>
                {working ? "兌換處理中…" : pending ? "重試原兌換請求" : "確認兌換"}
              </Button>
            </Row>
          </>
        )}
      </Modal>
    </Tile>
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
        <TileGrid>
          {catalog.data.items.map((item) => (
            <RedemptionCard key={item.id} item={item} balance={points.data?.balance} quote={quote} />
          ))}
        </TileGrid>
      )}
    </Stack>
  );
}
