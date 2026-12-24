import { useState } from "react";
import type { LogPage } from "../../shared/operation-log";
import { issueReasons, issueSources, type SystemIssue } from "../../shared/system-issues";
import { api } from "../api";
import { Button, Heading, Muted, Row, Stack, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { DataTable } from "./DataTable";
import { Pager } from "./Pager";

/** 舊資料可能有已移除的原因（例如 simulated），當成原因不明 */
const reasonOf = (issue: SystemIssue) => issueReasons[issue.reason] ?? issueReasons.unknown;

/** AI 失敗與伺服器錯誤的原因和建議處理方式，給工程人員排查 */
export function IssuesPage() {
  const operator = useOperator();
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api<LogPage<SystemIssue>>(`/admin/issues?page=${page}`, { operator }), [page]);
  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>系統問題</Heading>
        <Button onClick={reload}>重新整理</Button>
      </Row>
      <Muted>AI 失敗與伺服器錯誤會記在這裡，最近的在前。</Muted>
      <DataTable head={["時間（實際時間）", "功能", "原因", "建議處理", "詳細內容"]} items={data?.items} error={error}
        empty={{ title: "目前沒有系統問題。", description: "AI 功能失敗或伺服器發生錯誤時，會列出原因。" }}>
        {(i) => (
          <TableRow key={i.id}>
            <TableCell nowrap>{i.at.replace("T", " ")}</TableCell>
            <TableCell nowrap>{issueSources[i.source]}</TableCell>
            <TableCell wide>{reasonOf(i).label}</TableCell>
            <TableCell wide>{reasonOf(i).hint}</TableCell>
            <TableCell wide>{i.provider ? `${i.provider}｜` : ""}{i.detail}</TableCell>
          </TableRow>
        )}
      </DataTable>
      {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onChange={setPage} />}
    </Stack>
  );
}
