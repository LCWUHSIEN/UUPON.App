import { Link, useParams } from "react-router-dom";
import { weekdayLabels } from "../../shared/hours";
import { api, type MemberBrand, type MemberStore } from "../api";
import { Alert, Badge, Card, Muted, Row, Stack, Table } from "../ui";
import { useLoad } from "../useLoad";

export function StorePage() {
  const { id } = useParams();
  const page = useLoad(() => api<{ store: MemberStore; brand: MemberBrand }>(`/member/stores/${id}`), [id]);
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Muted>載入中…</Muted>;
  const { store, brand } = page.data;
  // 從星期一開始列
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <Stack gap={16}>
      <Stack gap={6}>
        <Link to={`/brands/${brand.id}`}>← {brand.name}</Link>
        <h1>{store.name}</h1>
        <Row>
          <Badge tone={store.openNow ? "ok" : "neutral"}>{store.openNow ? "營業中" : "已打烊"}</Badge>
        </Row>
        <p>{store.address}</p>
      </Stack>
      <Card>
        <h2>營業時間</h2>
        <Table head={["星期", "時間"]}>
          {order.map((d) => {
            const h = store.hours[d];
            return (
              <tr key={d}>
                <td>星期{weekdayLabels[d]}</td>
                <td>{h ? `${h.open}–${h.close}` : "公休"}</td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </Stack>
  );
}
