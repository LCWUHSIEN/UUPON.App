import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { endingInDays, sortByTodo } from "../../shared/campaign-list";
import { hasBeenPublished, statusLabels, type DisplayStatus } from "../../shared/lifecycle";
import { approvalUrgencyLabels, effectivePublishDate } from "../../shared/schedule";
import { api, type Brand, type CampaignListItem } from "../api";
import { placementName, statusLabel, statusTone, taskTemplateName } from "../labels";
import { Badge, Button, ButtonLink, Chips, Field, FilterRow, Heading, Input, Muted, Row, Select, Stack, TableCell, TableRow, TextLink } from "../ui";
import { can } from "../../shared/roles";
import { useLoad } from "../useLoad";
import { rememberListSearch } from "./BackToList";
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
  // 篩選放在網址，看完活動返回時還在
  const [params, setParams] = useSearchParams();
  const filter = filters.find((f) => f.value === params.get("status"))?.value ?? "all";
  const brandId = params.get("brand") ?? "";
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const setParam = (key: string, value: string) => setParams((p) => {
    const next = new URLSearchParams(p);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  // 打字停一下才寫進網址，瀏覽器限制短時間內更新網址的次數
  useEffect(() => {
    if (text === q) return;
    const timer = setTimeout(() => setParam("q", text), 300);
    return () => clearTimeout(timer);
  });
  useEffect(() => rememberListSearch(params.size > 0 ? `?${params}` : ""), [params]);
  const clear = () => { setText(""); setParams({}, { replace: true }); };

  const list = useLoad(async () => {
    const [{ campaigns }, settings] = await Promise.all([
      api<{ campaigns: CampaignListItem[] }>("/admin/campaigns"), api<{ displayTime: string }>("/settings"),
    ]);
    return { campaigns, today: settings.displayTime.slice(0, 10) };
  }, []);
  const brands = useLoad(() => api<{ items: Brand[] }>("/admin/brands"), []);
  const brandName = (id: string | null) => brands.data?.items.find((b) => b.id === id)?.name ?? "—";
  const today = list.data?.today ?? "";
  const keyword = text.trim().toLowerCase();
  const found = list.data?.campaigns.filter((c) => (!brandId || c.brandId === brandId) && c.name.toLowerCase().includes(keyword));
  // 數量跟著搜尋與品牌變動；沒有活動的狀態不列出，選取中的除外
  const chips = filters.flatMap((f) => {
    const count = found?.filter((c) => matches(f.value, c.displayStatus)).length;
    return count === 0 && f.value !== "all" && f.value !== filter ? [] : [{ value: f.value, label: count === undefined ? f.label : `${f.label} ${count}` }];
  });
  const rows = found && sortByTodo(found.filter((c) => matches(filter, c.displayStatus)), today);
  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>活動</Heading>
        <Row>
          <ButtonLink to="/admin/campaigns/calendar">活動時間軸</ButtonLink>
          {editable && (
            <>
              <ButtonLink to="/admin/campaigns/generate">用 AI 產生活動</ButtonLink>
              <ButtonLink variant="primary" to="/admin/campaigns/new">新增活動</ButtonLink>
            </>
          )}
        </Row>
      </Row>
      <FilterRow>
        <Field label="搜尋活動"><Input value={text} placeholder="輸入活動名稱" maxLength={50} onChange={(e) => setText(e.target.value)} /></Field>
        <Field label="品牌">
          <Select placeholder="全部品牌" value={brandId} onChange={(e) => setParam("brand", e.target.value)}
            options={(brands.data?.items ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
      </FilterRow>
      <Chips label="活動狀態" value={filter} onChange={(f) => setParam("status", f === "all" ? "" : f)} items={chips} />
      <Muted>待審核、草稿和快結束的活動排在最前面。</Muted>
      <DataTable head={["活動", "狀態", "品牌", { name: "任務性質", wideOnly: true }, { name: "版位", wideOnly: true }, "活動期間", "完成人數"]} items={rows} error={list.error}
        empty={list.data?.campaigns.length === 0
          ? { title: "目前沒有活動。", description: editable ? "新增活動，或輸入關鍵字，用 AI 產生活動。" : undefined }
          : { title: "沒有符合的活動。", action: <Button onClick={clear}>看全部活動</Button> }}>
        {(c) => {
          const left = endingInDays(c, today);
          return (
            <TableRow key={c.id}>
              <TableCell wide><TextLink to={`/admin/campaigns/${c.id}`}>{c.name || "（未命名）"}</TextLink></TableCell>
              <TableCell>
                <Stack gap={4}>
                  <Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge>
                  {c.approvalUrgency && <Badge tone={c.approvalUrgency === "overdue" ? "danger" : "warn"}>{approvalUrgencyLabels[c.approvalUrgency]}</Badge>}
                  {left !== null && <Badge tone="warn">{left === 0 ? "今天結束" : `剩 ${left} 天`}</Badge>}
                </Stack>
              </TableCell>
              <TableCell>{brandName(c.brandId)}</TableCell>
              <TableCell wideOnly>{taskTemplateName(c.templateId)}</TableCell>
              <TableCell wideOnly>{placementName(c.placement)}</TableCell>
              <TableCell nowrap>
                <Stack gap={4}>
                  <span>{c.startDate ?? "?"} – {c.endDate ?? "?"}</span>
                  {(c.displayStatus === "scheduled" || c.publishDate) && <Muted>{effectivePublishDate(c)} 發布</Muted>}
                </Stack>
              </TableCell>
              <TableCell nowrap>
                <Stack gap={4}>
                  <span>{hasBeenPublished(c.status) ? `${c.passedCount.toLocaleString("en-US")}／${c.quota?.toLocaleString("en-US") ?? "—"}` : "—"}</span>
                  {c.responseCount ? <TextLink to={`/admin/campaigns/${c.id}#survey-summary`}>查看摘要</TextLink> : null}
                </Stack>
              </TableCell>
            </TableRow>
          );
        }}
      </DataTable>
    </Stack>
  );
}
