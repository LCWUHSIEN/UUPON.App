import { useRef, useState } from "react";
import { pointsShortfall, type RedemptionRequest, type RedemptionResult } from "../../shared/redemption";
import { api, ApiError } from "../api";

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
export function useRedemption({ id, pointCost, balance, quote }: {
  id: string;
  /** 目前顯示的所需點數與點數餘額；還沒載入時不能送出新的兌換 */
  pointCost: number | undefined;
  balance: number | undefined;
  /** 提供所需點數的載入結果。兌換被拒後要等它重新載入，才能用新的點數再兌換 */
  quote: { data: unknown; error: string | null; reload: () => void };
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
  const previousQuote = useRef(quote.data);
  const sending = useRef(false);
  const [working, setWorking] = useState(false);
  const needFreshQuote = awaitingQuote && quote.data === previousQuote.current;
  const quoteError = Boolean(quote.error);
  const notLoaded = pointCost === undefined || balance === undefined;
  // 已保存的原兌換請求一律可以重試；新的兌換在點數不夠時先擋下，不必等伺服器回覆
  const shortfall = !pending && pointCost !== undefined && balance !== undefined ? pointsShortfall(pointCost, balance) : 0;
  const blocked = working || !initial.storageAvailable || shortfall > 0 || (!pending && (needFreshQuote || quoteError || notLoaded));

  async function confirm() {
    if (sending.current || (!pending && (needFreshQuote || quoteError || notLoaded || shortfall > 0))) return;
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
      quote.reload();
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

  /** 清掉上一次的結果與說明，才能再兌換一次；還沒確認結果的請求會保留 */
  const reset = () => {
    setReceipt(undefined);
    setError("");
  };

  return { pending, receipt, error, working, shortfall, blocked, confirm, reset, storageAvailable: initial.storageAvailable };
}
