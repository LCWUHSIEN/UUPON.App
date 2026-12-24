import { useState } from "react";
import { hasBeenPublished, statusLabels, type DisplayStatus } from "../../shared/lifecycle";
import { api, type Brand, type CampaignListItem } from "../api";
import { placementName, statusLabel, statusTone, taskTemplateName } from "../labels";
import { Badge, Button, ButtonLink, Chips, Heading, Row, Stack, TableCell, TableRow, TextLink } from "../ui";
import { can } from "../../shared/roles";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { DataTable } from "./DataTable";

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
  const editable = can(useOperator().role, "campaign-edit");
  const [filter, setFilter] = useState<Filter>("all");
  const list = useLoad(() => api<{ campaigns: CampaignListItem[] }>("/admin/campaigns"), []);
  const brands = useLoad(() => api<{ items: Brand[] }>("/admin/brands"), []);
  const brandName = (id: string | null) => brands.data?.items.find((b) => b.id === id)?.name ?? "—";
  const rows = list.data?.campaigns.filter((c) => matches(filter, c.displayStatus));
  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>活動</Heading>
        {editable && (
          <Row>
            <ButtonLink to="/admin/campaigns/generate">AI 產生活動草稿</ButtonLink>
            <ButtonLink variant="primary" to="/admin/campaigns/new">新增活動</ButtonLink>
          </Row>
        )}
      </Row>
      <Chips label="活動狀態" value={filter} onChange={setFilter} items={filters} />
      <DataTable head={["活動", "狀態", "品牌", "任務性質", "版位", "活動期間", "問卷回覆"]} items={rows} error={list.error}
        empty={filter === "all"
          ? { title: "目前沒有活動。", description: editable ? "新增活動，或用 AI 產生活動草稿。" : undefined }
          : { title: "沒有符合的活動。", action: <Button onClick={() => setFilter("all")}>看全部活動</Button> }}>
        {(c) => (
          <TableRow key={c.id}>
            <TableCell wide><TextLink to={`/admin/campaigns/${c.id}`}>{c.name || "（未命名）"}</TextLink></TableCell>
            <TableCell><Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge></TableCell>
            <TableCell>{brandName(c.brandId)}</TableCell>
            <TableCell>{taskTemplateName(c.templateId)}</TableCell>
            <TableCell>{placementName(c.placement)}</TableCell>
            <TableCell nowrap>{c.startDate ?? "?"} – {c.endDate ?? "?"}</TableCell>
            <TableCell nowrap>
              {c.responseCount
                ? <TextLink to={`/admin/campaigns/${c.id}#survey-summary`}>查看摘要（{c.responseCount.toLocaleString("en-US")} 則）</TextLink>
                : c.responseCount === 0 && hasBeenPublished(c.status) ? "尚無回覆" : "—"}
            </TableCell>
          </TableRow>
        )}
      </DataTable>
    </Stack>
  );
}
