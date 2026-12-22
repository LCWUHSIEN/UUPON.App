import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { pointsShortfall, type RedemptionItem, type RedemptionRequest, type RedemptionResult } from "../../shared/redemption";
import { api, ApiError } from "../api";
import { Alert, Button, ButtonLink, Card, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { RedemptionLocations } from "./RedemptionCatalog";

const storageKey = (id: string) => `uupon:pending-redemption:${id}`;

function readPending(id: string): RedemptionRequest | null {
  const value = sessionStorage.getItem(storageKey(id));
  if (!value) return null;
  try {
    const saved: unknown = JSON.parse(value);
    if (!saved || typeof saved !== "object") return null;
    const { itemId, requestId, expectedPoints } = saved as Partial<RedemptionRequest>;
    if (itemId !== id || typeof requestId !== "string"
      || typeof expectedPoints !== "number" || !Number.isSafeInteger(expectedPoints) || expectedPoints < 1) return null;
    return { itemId, requestId, expectedPoints };
  } catch {
    return null;
  }
}

function clearPending(id: string) {
  try {
    sessionStorage.removeItem(storageKey(id));
  } catch {
    // If storage becomes unavailable, any saved request can still be replayed safely.
  }
}

/**
 * 兌換一個項目：先把請求存在此分頁再送出，失敗時可以重試同一個請求，不會重複扣點。
 * 兌換確認頁與兌點商城的卡片共用。quote 是最新的報價或餘額資料，reload 重新取得它。
 */
export function useRedemption({ id, pointCost, balance, quote, quoteError, reload }: {
  id: string;
  pointCost: number | undefined;
  balance: number | undefined;
  quote: unknown;
  quoteError: boolean;
  reload: () => void;
}) {
  const [initial] = useState(() => {
    try {
      return { request: readPending(id), storageAvailable: true };
    } catch {
      return { request: null, storageAvailable: false };
    }
  });
  const [pending, setPending] = useState(initial.request);
  const [receipt, setReceipt] = useState<RedemptionResult>();
  const [error, setError] = useState("");
  const [awaitingQuote, setAwaitingQuote] = useState(false);
  const previousQuote = useRef(quote);
  const sending = useRef(false);
  const [working, setWorking] = useState(false);
  const needFreshQuote = awaitingQuote && quote === previousQuote.current;
  // 已保存的原兌換請求一律可以重試；新的兌換在點數不夠時先擋下，不必等伺服器回覆
  const shortfall = !pending && pointCost !== undefined && balance !== undefined ? pointsShortfall(pointCost, balance) : 0;
  const blocked = working || !initial.storageAvailable || shortfall > 0 || (!pending && (needFreshQuote || quoteError));

  async function confirm() {
    if (sending.current || (!pending && (needFreshQuote || quoteError || shortfall > 0))) return;
    const request = pending ?? (pointCost !== undefined ? { itemId: id, requestId: crypto.randomUUID(), expectedPoints: pointCost } : null);
    if (!request) return;
    try {
      sessionStorage.setItem(storageKey(id), JSON.stringify(request));
    } catch {
      setError("無法保存兌換請求，請確認瀏覽器允許此分頁儲存資料。");
      return;
    }
    sending.current = true;
    setWorking(true);
    setPending(request);
    setError("");

    try {
      const result = await api<RedemptionResult>("/member/redemptions", { method: "POST", body: request });
      clearPending(id);
      setPending(null);
      setReceipt(result);
      reload();
    } catch (err) {
      if (err instanceof ApiError && err.status !== undefined && [404, 409, 422].includes(err.status)) {
        clearPending(id);
        setPending(null);
        setError(err.message);
        previousQuote.current = quote;
        setAwaitingQuote(true);
        reload();
      } else {
        setError("尚未確認兌換結果，請重試原兌換請求。");
      }
    } finally {
      sending.current = false;
      setWorking(false);
    }
  }

  return { pending, receipt, error, working, shortfall, blocked, confirm, storageAvailable: initial.storageAvailable };
}

function ConfirmItem({ id }: { id: string }) {
  const quote = useLoad(() => api<{ item: RedemptionItem; balance: number }>(`/member/redemption-items/${encodeURIComponent(id)}`), [id]);
  const item = quote.data?.item;
  const { pending, receipt, error, working, shortfall, blocked, confirm, storageAvailable } = useRedemption({
    id, pointCost: item?.pointCost, balance: quote.data?.balance,
    quote: quote.data, quoteError: Boolean(quote.error), reload: quote.reload,
  });
  const initial = { storageAvailable };

  return (
    <Stack gap={16}>
      <Link to="/rewards">返回兌點商城</Link>
      <h1>{item?.title ?? "兌換確認"}</h1>
      {quote.error && !pending && !receipt && <Alert tone="danger">{quote.error}</Alert>}
      {!quote.data && !quote.error && !pending && <Muted>載入中…</Muted>}
      {!initial.storageAvailable && <Alert tone="danger">此分頁無法保存兌換請求。</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {receipt ? (
        <Card>
          <Stack>
            <Alert tone="ok">兌換成功，已扣除 {receipt.pointsSpent} 點。</Alert>
            <p>點數餘額 {receipt.balance} 點</p>
            <ButtonLink to={`/tickets/${encodeURIComponent(receipt.ticketId)}`}>查看票券</ButtonLink>
          </Stack>
        </Card>
      ) : (item || pending) && (
        <Card>
          <Stack>
            <p>所需點數 {pending?.expectedPoints ?? item?.pointCost} 點</p>
            {quote.data && <p>點數餘額 {quote.data.balance} 點</p>}
            {item && <RedemptionLocations brand={item.brand} stores={item.stores} />}
            {item?.expiresOn && <p>票券有效至 {item.expiresOn}（含當日）</p>}
            {pending && <Muted>原兌換請求已保存於此分頁。</Muted>}
            {shortfall > 0 && (
              <Row>
                <strong>還差 {shortfall} 點</strong>
                <Link to="/tasks">去做任務賺點數</Link>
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
