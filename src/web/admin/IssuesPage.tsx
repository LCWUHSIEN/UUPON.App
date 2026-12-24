import { useState } from "react";
import type { LogPage } from "../../shared/operation-log";
import { issueReasons, issueSources, type SystemIssue } from "../../shared/system-issues";
import { api } from "../api";
import { Badge, Button, Heading, Muted, Row, Stack, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";
import { DataTable } from "./DataTable";
import { Pager } from "./Pager";

/** AI 失敗與伺服器錯誤的原因和建議處理方式，給工程人員排查 */
export function IssuesPage() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api<LogPage<SystemIssue>>(`/admin/issues?page=${page}`), [page]);
  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>系統問題</Heading>
        <Button onClick={reload}>重新整理</Button>
      </Row>
      <Muted>AI 失敗與伺服器錯誤會記在這裡，最近的在前。標示「展示」的是開啟「模擬 AI 失敗」造成的，不必處理。</Muted>
      <DataTable head={["時間（實際時間）", "功能", "類型", "原因", "建議處理", "詳細內容"]} items={data?.items} error={error}
        empty={{ title: "目前沒有系統問題。", description: "AI 功能失敗或伺服器發生錯誤時，會列出原因。" }}>
        {(i) => (
          <TableRow key={i.id}>
            <TableCell nowrap>{i.at.replace("T", " ")}</TableCell>
            <TableCell nowrap>{issueSources[i.source]}</TableCell>
            <TableCell nowrap>{i.reason === "simulated" ? <Badge tone="info">展示</Badge> : <Badge tone="danger">異常</Badge>}</TableCell>
            <TableCell wide>{issueReasons[i.reason].label}</TableCell>
            <TableCell wide>{issueReasons[i.reason].hint}</TableCell>
            <TableCell wide>{i.provider ? `${i.provider}｜` : ""}{i.detail}</TableCell>
          </TableRow>
        )}
      </DataTable>
      {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onChange={setPage} />}
    </Stack>
  );
}
