import { useState } from "react";
import { hasBeenPublished, statusLabels, type DisplayStatus } from "../../shared/lifecycle";
import { approvalUrgencyLabels, effectivePublishDate } from "../../shared/schedule";
import { api, type Brand, type CampaignListItem } from "../api";
import { placementName, statusLabel, statusTone, taskTemplateName } from "../labels";
import { Badge, Button, ButtonLink, Chips, Heading, Muted, Row, Stack, TableCell, TableRow, TextLink } from "../ui";
import { can } from "../../shared/roles";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { DataTable } from "./DataTable";

type Filter = "all" | "draft" | "pending" | "scheduled" | "published" | "ended" | "cancelled" | "taken-down";
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "全部" },
  ...(["draft", "pending", "scheduled", "published", "ended", "cancelled", "taken-down"] as const).map((s) => ({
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
  const matched = list.data?.campaigns.filter((c) => matches(filter, c.displayStatus));
  // 已排程的活動依發布日由近到遠，其他照最近更新
  const rows = filter === "scheduled"
    ? matched?.sort((a, b) => (effectivePublishDate(a) ?? "").localeCompare(effectivePublishDate(b) ?? "")) : matched;
  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>活動</Heading>
        <Row>
          <ButtonLink to="/admin/campaigns/calendar">活動月曆</ButtonLink>
          {editable && (
            <>
              <ButtonLink to="/admin/campaigns/plan">用 AI 產生活動</ButtonLink>
              <ButtonLink variant="primary" to="/admin/campaigns/new">新增活動</ButtonLink>
            </>
          )}
        </Row>
      </Row>
      <Chips label="活動狀態" value={filter} onChange={setFilter} items={filters} />
      <DataTable head={["活動", "狀態", "品牌", "任務性質", "版位", "活動期間", "問卷回覆"]} items={rows} error={list.error}
        empty={filter === "all"
          ? { title: "目前沒有活動。", description: editable ? "新增活動，或上傳企劃，用 AI 產生活動。" : undefined }
          : { title: "沒有符合的活動。", action: <Button onClick={() => setFilter("all")}>看全部活動</Button> }}>
        {(c) => (
          <TableRow key={c.id}>
            <TableCell wide><TextLink to={`/admin/campaigns/${c.id}`}>{c.name || "（未命名）"}</TextLink></TableCell>
            <TableCell>
              <Stack gap={4}>
                <Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge>
                {c.approvalUrgency && <Badge tone={c.approvalUrgency === "overdue" ? "danger" : "warn"}>{approvalUrgencyLabels[c.approvalUrgency]}</Badge>}
              </Stack>
            </TableCell>
            <TableCell>{brandName(c.brandId)}</TableCell>
            <TableCell>{taskTemplateName(c.templateId)}</TableCell>
            <TableCell>{placementName(c.placement)}</TableCell>
            <TableCell nowrap>
              <Stack gap={4}>
                <span>{c.startDate ?? "?"} – {c.endDate ?? "?"}</span>
                {(c.displayStatus === "scheduled" || c.publishDate) && <Muted>{effectivePublishDate(c)} 發布</Muted>}
              </Stack>
            </TableCell>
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
