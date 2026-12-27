import { useState } from "react";
import { operationGroupIds, operationGroups, targetKindLabels, type OperationGroup, type OperationPage } from "../../shared/operation-log";
import { api } from "../api";
import { logActionLabel } from "../labels";
import { Alert, Button, Chips, Field, FilterRow, Heading, Input, Muted, Select, Stack, TableCell, TableRow, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { DataTable } from "./DataTable";
import { Pager } from "./Pager";

type Filter = "all" | OperationGroup;
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "全部" },
  ...operationGroupIds.map((id) => ({ value: id, label: operationGroups[id].label })),
];

const everything = { filter: "all" as Filter, actor: "", from: "", to: "", page: 1 };

/** 管理端所有操作的紀錄：誰、什麼時候、對什麼做了什麼。只能查閱，不能修改。 */
export function OperationsPage() {
  const operator = useOperator();
  const [{ filter, actor, from, to, page }, setView] = useState(everything);
  // 換了篩選就回到第一頁
  const set = (patch: Partial<typeof everything>) => setView((v) => ({ ...v, page: 1, ...patch }));
  const reversed = from !== "" && to !== "" && from > to;
  const query = new URLSearchParams({ page: String(page) });
  if (filter !== "all") query.set("group", filter);
  if (actor) query.set("actor", actor);
  if (from && !reversed) query.set("from", from);
  if (to && !reversed) query.set("to", to);
  const { data, error } = useLoad(() => api<OperationPage>(`/admin/operations?${query}`, { operator }), [query.toString()]);
  const filtered = filter !== "all" || actor !== "" || from !== "" || to !== "";
  return (
    <Stack gap={16}>
      <Heading level={1}>操作紀錄</Heading>
      <Muted>時間是操作當下的實際時間，不是展示時間。首版沒有登入，操作者與角色是在展示控制選的，不能證明是本人。</Muted>
      <FilterRow>
        <Field label="從"><Input type="date" value={from} onChange={(e) => set({ from: e.target.value })} /></Field>
        <Field label="到"><Input type="date" value={to} onChange={(e) => set({ to: e.target.value })} /></Field>
        <Field label="操作者">
          <Select placeholder="全部操作者" value={actor} onChange={(e) => set({ actor: e.target.value })}
            options={(data?.actors ?? (actor ? [actor] : [])).map((name) => ({ value: name, label: name }))} />
        </Field>
      </FilterRow>
      {reversed && <Alert tone="warn">開始日期不能晚於結束日期，目前沒有套用日期。</Alert>}
      <Chips label="動作" value={filter} onChange={(f) => set({ filter: f })} items={filters} />
      <DataTable head={["時間（實際時間）", "操作者", "動作", "對象", "說明"]} items={data?.items} error={error}
        empty={!filtered
          ? { title: "目前沒有操作紀錄。" }
          : { title: "沒有符合的操作紀錄。", action: <Button onClick={() => setView(everything)}>看全部紀錄</Button> }}>
        {(o) => (
          <TableRow key={o.id}>
            <TableCell nowrap>{o.at.replace("T", " ")}</TableCell>
            <TableCell nowrap>{o.actor}</TableCell>
            <TableCell nowrap>{logActionLabel(o.action)}</TableCell>
            <TableCell wide>
              {targetKindLabels[o.targetKind]}：
              {o.targetKind === "campaign"
                ? <TextLink to={`/admin/campaigns/${o.targetId}`}>{o.targetName || "（未命名）"}</TextLink>
                : o.targetName}
            </TableCell>
            <TableCell wide>{o.detail || "—"}</TableCell>
          </TableRow>
        )}
      </DataTable>
      {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onChange={(p) => set({ page: p })} />}
    </Stack>
  );
}
