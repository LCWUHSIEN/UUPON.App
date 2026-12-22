import { useState } from "react";
import { statusLabels, type DisplayStatus } from "../../shared/lifecycle";
import { api, type Brand, type Campaign } from "../api";
import { placementName, statusLabel, statusTone } from "../labels";
import { Alert, Badge, ButtonLink, Chips, Heading, Row, Stack, Table, TableCell, TableRow, TextLink } from "../ui";
import { useLoad } from "../useLoad";

type Filter = "all" | "draft" | "pending" | "published" | "ended" | "cancelled" | "taken-down";
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "全部" },
  ...(["draft", "pending", "published", "ended", "cancelled", "taken-down"] as const).map((s) => ({
    value: s,
    label: statusLabels[s],
  })),
];
const matches = (f: Filter, s: DisplayStatus) =>
  f === "all" || s === f || (f === "published" && s === "published-not-started");

export function CampaignList() {
  const [filter, setFilter] = useState<Filter>("all");
  const list = useLoad(() => api<{ campaigns: Campaign[] }>("/admin/campaigns"), []);
  const brands = useLoad(() => api<{ items: Brand[] }>("/admin/brands"), []);
  const brandName = (id: string | null) => brands.data?.items.find((b) => b.id === id)?.name ?? "—";
  const rows = list.data?.campaigns.filter((c) => matches(filter, c.displayStatus)) ?? [];
  return (
    <Stack gap={16}>
      <Row>
        <Heading level={1}>活動</Heading>
        <ButtonLink variant="primary" to="/admin/campaigns/new">新增活動</ButtonLink>
        <ButtonLink to="/admin/campaigns/generate">AI 產生活動草稿</ButtonLink>
      </Row>
      <Chips label="活動狀態" value={filter} onChange={setFilter} items={filters} />
      {list.error && <Alert tone="danger">{list.error}</Alert>}
      <Table head={["活動", "品牌", "狀態", "版位", "活動期間"]}>
        {rows.map((c) => (
          <TableRow key={c.id}>
            <TableCell><TextLink to={`/admin/campaigns/${c.id}`}>{c.name || "（未命名）"}</TextLink></TableCell>
            <TableCell>{brandName(c.brandId)}</TableCell>
            <TableCell><Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge></TableCell>
            <TableCell>{placementName(c.placement)}</TableCell>
            <TableCell>{c.startDate ?? "?"} – {c.endDate ?? "?"}</TableCell>
          </TableRow>
        ))}
        {list.data && rows.length === 0 && (
          <TableRow><TableCell colSpan={5}>沒有符合的活動。</TableCell></TableRow>
        )}
      </Table>
    </Stack>
  );
}
