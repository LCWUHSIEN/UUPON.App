import { useCallback, useEffect, useState } from "react";

/**
 * 讀取資料；deps 改變時重新讀取，reload() 可手動重讀。
 * 讀取失敗時清掉先前的資料，避免畫面把舊結果當成新請求的答案。
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  useEffect(() => {
    let alive = true;
    run().then(
      (d) => alive && (setData(d), setError(null)),
      (e: Error) => alive && (setData(null), setError(e.message)),
    );
    return () => {
      alive = false;
    };
  }, [run, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
