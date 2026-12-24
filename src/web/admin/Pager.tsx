import { Button, Muted, Row } from "../ui";

/** 上一頁、下一頁；只有一頁時不顯示 */
export function Pager({ page, total, pageSize, onChange }: { page: number; total: number; pageSize: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  return (
    <Row>
      <Button disabled={page === 1} onClick={() => onChange(page - 1)}>上一頁</Button>
      <Muted>第 {page} 頁，共 {pages} 頁</Muted>
      <Button disabled={page === pages} onClick={() => onChange(page + 1)}>下一頁</Button>
    </Row>
  );
}
