import { taskDecisionLabels, type CampaignTaskRecords } from "../../shared/task-verification";
import { api } from "../api";
import { Alert, Card, Heading, Muted, Stack, Table, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";

export function TaskRecords({ campaignId, isPurchase }: { campaignId: string; isPurchase: boolean }) {
  const records = useLoad(() => api<CampaignTaskRecords>(`/admin/campaigns/${encodeURIComponent(campaignId)}/task-records`), [campaignId]);
  if (records.error) return <Alert tone="danger">{records.error}</Alert>;
  if (!records.data) return <Muted>載入任務驗證及發點紀錄中…</Muted>;

  const { verifications, grants } = records.data;
  return (
    <Stack>
      <Card testId="task-verifications">
        <Heading level={2}>{isPurchase ? "模擬 POS 消費驗證紀錄" : "任務驗證紀錄"}</Heading>
        {verifications.length === 0 ? <Muted>目前沒有任務驗證紀錄。</Muted> : (
          <Table head={["驗證編號", "時間", "模擬會員", "結果", "原因"]}>
            {verifications.map(({ id, at, memberId, result, reason }) => (
              <TableRow key={id}>
                <TableCell>{id}</TableCell>
                <TableCell nowrap>{at.replace("T", " ")}</TableCell>
                <TableCell>{memberId}</TableCell>
                <TableCell>{result === "passed" ? "通過" : "未通過"}</TableCell>
                <TableCell>{reason ? taskDecisionLabels[reason] : "—"}</TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Card>
      <Card testId="task-grants">
        <Heading level={2}>發點紀錄</Heading>
        {grants.length === 0 ? <Muted>目前沒有發點紀錄。</Muted> : (
          <Table head={["時間", "模擬會員", "點數", "驗證編號"]}>
            {grants.map(({ id, at, memberId, delta, verificationId }) => (
              <TableRow key={id}>
                <TableCell nowrap>{at.replace("T", " ")}</TableCell>
                <TableCell>{memberId}</TableCell>
                <TableCell>+{delta} 點</TableCell>
                <TableCell>{verificationId ?? "—"}</TableCell>
              </TableRow>
            ))}
          </Table>
        )}
      </Card>
    </Stack>
  );
}
