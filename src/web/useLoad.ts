import { useCallback, useEffect, useState } from "react";

/**
 * error 是給畫面的訊息；failure 是原本的錯誤，用來分辨 AI 失敗。
 * 讀取資料；deps 改變時重新讀取，reload() 可手動重讀。
 * 讀取失敗時清掉先前的資料，避免畫面把舊結果當成新請求的答案。
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  useEffect(() => {
    let alive = true;
    run().then(
      (d) => alive && (setData(d), setError(null)),
      (e: Error) => alive && (setData(null), setError(e)),
    );
    return () => {
      alive = false;
    };
  }, [run, tick]);
  return { data, error: error?.message ?? null, failure: error, reload: () => setTick((t) => t + 1) };
}
