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

function ConfirmItem({ id }: { id: string }) {
  const quote = useLoad(() => api<{ item: RedemptionItem; balance: number }>(`/member/redemption-items/${encodeURIComponent(id)}`), [id]);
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
  const previousQuote = useRef(quote.data);
  const sending = useRef(false);
  const [working, setWorking] = useState(false);
  const item = quote.data?.item;
  const needFreshQuote = awaitingQuote && quote.data === previousQuote.current;
  // 已保存的原兌換請求一律可以重試；新的兌換在點數不夠時先擋下，不必等伺服器回覆
  const shortfall = !pending && item && quote.data ? pointsShortfall(item.pointCost, quote.data.balance) : 0;

  async function confirm() {
    if (sending.current || (!pending && (needFreshQuote || quote.error || shortfall > 0))) return;
    const request = pending ?? (item && { itemId: id, requestId: crypto.randomUUID(), expectedPoints: item.pointCost });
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
    } catch (err) {
      if (err instanceof ApiError && err.status !== undefined && [404, 409, 422].includes(err.status)) {
        clearPending(id);
        setPending(null);
        setError(err.message);
        previousQuote.current = quote.data;
        setAwaitingQuote(true);
        quote.reload();
      } else {
        setError("尚未確認兌換結果，請重試原兌換請求。");
      }
    } finally {
      sending.current = false;
      setWorking(false);
    }
  }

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
            <Button variant="primary" disabled={working || !initial.storageAvailable || shortfall > 0 || (!pending && (needFreshQuote || Boolean(quote.error)))} onClick={confirm}>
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
