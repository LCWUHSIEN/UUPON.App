import { useParams } from "react-router-dom";
import { weekdayDisplayOrder, weekdayLabels } from "../../shared/hours";
import { api, type MemberBrand, type MemberStore } from "../api";
import {
  Alert,
  Badge,
  Card,
  ExternalButtonLink,
  Heading,
  Muted,
  Row,
  Stack,
  Table,
  TableCell,
  TableRow,
  TextLink,
} from "../ui";
import { useLoad } from "../useLoad";

/** Google 地圖的導航網址：以門市地址為目的地，出發地由地圖用目前位置 */
const directionsUrl = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

export function StorePage() {
  const { id } = useParams();
  const page = useLoad(() => api<{ store: MemberStore; brand: MemberBrand }>(`/member/stores/${id}`), [id]);
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Muted>載入中…</Muted>;
  const { store, brand } = page.data;
  return (
    <Stack gap={16}>
      <Stack gap={6}>
        <TextLink to={`/brands/${brand.id}`}>← {brand.name}</TextLink>
        <Heading level={1}>{store.name}</Heading>
        <Row>
          <Badge tone={store.openNow ? "ok" : "neutral"}>{store.openNow ? "營業中" : "已打烊"}</Badge>
        </Row>
        <Row>
          <span>{store.address}</span>
          <ExternalButtonLink href={directionsUrl(store.address)}>Google 地圖導航</ExternalButtonLink>
        </Row>
      </Stack>
      <Card>
        <Heading level={2}>營業時間</Heading>
        <Table head={["星期", "時間"]}>
          {weekdayDisplayOrder.map((d) => {
            const h = store.hours[d];
            return (
              <TableRow key={d}>
                <TableCell>星期{weekdayLabels[d]}</TableCell>
                <TableCell>{h ? `${h.open}–${h.close}` : "公休"}</TableCell>
              </TableRow>
            );
          })}
        </Table>
      </Card>
    </Stack>
  );
}
