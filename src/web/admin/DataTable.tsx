import type { ReactNode } from "react";
import { Alert, Empty, Muted, Table, type Column } from "../ui";

/**
 * 管理端清單共用的表格：讀取失敗、載入中、沒有資料時各有說明。
 * 沒有任何資料與篩選後沒有符合的，由呼叫端給不同的 empty。
 */
export function DataTable<T>({ head, pinLast, items, error, empty, children }: {
  head: Column[];
  /** 最後一欄（操作）固定在右側 */
  pinLast?: boolean;
  items: T[] | undefined;
  error?: string | null;
  empty: { title: string; description?: string; action?: ReactNode };
  children: (item: T) => ReactNode;
}) {
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!items) return <Muted>載入中…</Muted>;
  if (items.length === 0) return <Empty {...empty} />;
  return <Table head={head} pinLast={pinLast}>{items.map(children)}</Table>;
}
