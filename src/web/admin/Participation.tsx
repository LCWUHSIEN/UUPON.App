import { useState } from "react";
import { RECENT_RECORDS, taskDecisionLabels, type CampaignParticipation } from "../../shared/task-verification";
import { api } from "../api";
import { Alert, Card, Disclosure, Fact, Facts, Heading, Muted, Stack, Table, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";

const number = (n: number) => n.toLocaleString("en-US");

/** 參與概況：會員再多也只顯示總數；最近幾筆紀錄平常收合，需要核對時才展開。 */
export function Participation({ campaignId, isPurchase }: { campaignId: string; isPurchase: boolean }) {
  const load = useLoad(() => api<CampaignParticipation>(`/admin/campaigns/${encodeURIComponent(campaignId)}/participation`), [campaignId]);
  const [open, setOpen] = useState(false);
  if (load.error) return <Alert tone="danger">{load.error}</Alert>;
  if (!load.data) return <Muted>載入參與概況中…</Muted>;

  const { passed, quota, issuedPoints, budget, rejections, recent } = load.data;
  const rejected = rejections.reduce((sum, { count }) => sum + count, 0);
  return (
    <Stack>
      <Card testId="participation">
        <Stack>
          <Heading level={2}>參與概況</Heading>
          <Facts wide>
            <Fact label="已完成">{number(passed)} 人{quota !== null && `（名額 ${number(quota)} 人）`}</Fact>
            <Fact label="已發點數">{number(issuedPoints)} 點{budget !== null && `（預算 ${number(budget)} 點）`}</Fact>
            <Fact label="未通過">{number(rejected)} 次</Fact>
            {rejections.length > 0 && (
              <Fact label="未通過原因">{rejections.map(({ reason, count }) => `${taskDecisionLabels[reason]}（${number(count)} 次）`).join("、")}</Fact>
            )}
          </Facts>
        </Stack>
      </Card>
      <Disclosure testId="recent-records" isOpen={open} onOpenChange={setOpen}
        summary={`最近 ${RECENT_RECORDS} 筆${isPurchase ? "模擬 POS 消費驗證" : "任務驗證"}與發點紀錄`}>
        {recent.length === 0 ? <Muted>目前沒有紀錄。</Muted> : (
          <Table head={["驗證編號", "時間", "模擬會員", "結果", "原因", "發點"]}>
            {recent.map(({ id, at, memberId, result, reason, points }) => (
              <TableRow key={id} testId="recent-record">
                <TableCell>{id}</TableCell>
                <TableCell nowrap>{at.replace("T", " ")}</TableCell>
                <TableCell>{memberId}</TableCell>
                <TableCell>{result === "passed" ? "通過" : "未通過"}</TableCell>
                <TableCell>{reason ? taskDecisionLabels[reason] : "—"}</TableCell>
                <TableCell nowrap>{points === null ? "—" : `+${points} 點`}</TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Disclosure>
    </Stack>
  );
}
