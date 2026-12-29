import { useState, type ReactNode } from "react";
import type { NearbyOffer } from "../../shared/nearby";
import { demoMerchantBonus, redemptionKindLabels, type RedemptionItem } from "../../shared/redemption";
import { Alert, BrandMark, Button, ButtonLink, ItemCard, Modal, Points, Row, ShelfItem, Text, Tile } from "../ui";
import { MerchantBonus } from "./MerchantBonus";
import { brandLogo } from "./brandLogo";
import { itemImage, itemName } from "./redemptionImage";
import { useRedemption } from "./useRedemption";

/** 兌換項目的卡片內容；按鈕由使用的頁面決定 */
function RedemptionTile({ item, action, store }: {
  item: RedemptionItem;
  action: ReactNode;
  store?: NearbyOffer["store"];
}) {
  return (
    <ItemCard to={`/rewards/${encodeURIComponent(item.id)}`} label={item.title} headingLevel={2}
      image={itemImage(item)} tag={store ? `${store.distanceKm.toFixed(1)} 公里・${store.openNow ? "營業中" : "已打烊"}` : redemptionKindLabels[item.kind]} title={itemName(item)}
      brand={<BrandMark logo={brandLogo(item.brand)} name={store?.name ?? item.brand.name} />}
      points={<Points>{item.pointCost} 點</Points>} action={action} />
  );
}

/** 首頁的熱門兌換商品：點商品到商品頁兌換。品牌與名稱分開寫，和商城的卡片一致。 */
export function PopularItem({ item }: { item: RedemptionItem }) {
  return <ShelfItem to={`/rewards/${encodeURIComponent(item.id)}`} label={item.title} image={itemImage(item)}
    brand={item.brand.name} title={itemName(item)} points={<Points>{item.pointCost} 點</Points>} />;
}

/** 商城卡片。附近可兌換時（nearby）改顯示最近的門市與距離，已有票券就直接查看票券。
 * 按兌換後在對話框確認一次再扣點，過程與結果都在對話框裡，卡片大小不變。quote 重新載入時同時更新所需點數與點數餘額。 */
export function RedemptionCard({ item, balance, quote, nearby }: {
  item: RedemptionItem;
  balance: number | undefined;
  quote: { data: unknown; error: string | null; reload: () => void };
  nearby?: Pick<NearbyOffer, "store" | "ticketId">;
}) {
  const [open, setOpen] = useState(false);
  const redemption = useRedemption({ id: item.id, pointCost: item.pointCost, balance, quote });
  const { pending, receipt, error, working, shortfall, blocked, storageAvailable } = redemption;
  const start = () => {
    redemption.reset();
    setOpen(true);
  };
  const merchantBonus = demoMerchantBonus(item.id);
  const short = `還差 ${shortfall} 點`;
  return (
    <Tile testId={`redemption-${item.id}`}>
      <RedemptionTile item={item} store={nearby?.store} action={nearby?.ticketId && !pending
        ? <ButtonLink to={`/tickets/${encodeURIComponent(nearby.ticketId)}`}>查看票券</ButtonLink>
        : shortfall > 0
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
                ? <Text strong>點數不足，{short}。</Text>
                : <Text strong>確定用 {item.pointCost} 點兌換？</Text>}
            {merchantBonus && <MerchantBonus offer={merchantBonus} />}
            <Row align="end">
              <Button disabled={working} onClick={() => setOpen(false)}>取消</Button>
              {shortfall > 0 ? <ButtonLink variant="primary" to="/surveys">去賺點數</ButtonLink> : (
                <Button variant="primary" disabled={blocked} onClick={redemption.confirm}>
                  {working ? "兌換處理中…" : pending ? "重試原兌換請求" : "確認兌換"}
                </Button>
              )}
            </Row>
          </>
        )}
      </Modal>
    </Tile>
  );
}
