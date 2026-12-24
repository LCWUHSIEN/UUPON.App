import { useState } from "react";
import { operationGroupIds, operationGroups, targetKindLabels, type LogPage, type Operation, type OperationGroup } from "../../shared/operation-log";
import { api } from "../api";
import { logActionLabel } from "../labels";
import { Button, Chips, Heading, Muted, Stack, TableCell, TableRow, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { DataTable } from "./DataTable";
import { Pager } from "./Pager";

type Filter = "all" | OperationGroup;
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "全部" },
  ...operationGroupIds.map((id) => ({ value: id, label: operationGroups[id].label })),
];

/** 管理端所有操作的紀錄：誰、什麼時候、對什麼做了什麼。只能查閱，不能修改。 */
export function OperationsPage() {
  const operator = useOperator();
  const [{ filter, page }, setView] = useState<{ filter: Filter; page: number }>({ filter: "all", page: 1 });
  const { data, error } = useLoad(
    () => api<LogPage<Operation>>(`/admin/operations?page=${page}${filter === "all" ? "" : `&group=${filter}`}`, { operator }), [filter, page]);
  return (
    <Stack gap={16}>
      <Heading level={1}>操作紀錄</Heading>
      <Muted>時間是操作當下的實際時間，不是展示時間。首版沒有登入，操作者與角色是在展示控制選的，不能證明是本人。</Muted>
      <Chips label="動作" value={filter} onChange={(f) => setView({ filter: f, page: 1 })} items={filters} />
      <DataTable head={["時間（實際時間）", "操作者", "動作", "對象", "說明"]} items={data?.items} error={error}
        empty={filter === "all"
          ? { title: "目前沒有操作紀錄。" }
          : { title: "沒有符合的操作紀錄。", action: <Button onClick={() => setView({ filter: "all", page: 1 })}>看全部紀錄</Button> }}>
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
      {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onChange={(p) => setView({ filter, page: p })} />}
    </Stack>
  );
}
