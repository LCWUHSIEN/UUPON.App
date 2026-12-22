import { ticketStatusLabels, type AdminRedemption } from "../../shared/redemption";
import { api } from "../api";
import { Alert, Card, Heading, Muted, Stack, Table, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";

export function RedemptionsPage() {
  const result = useLoad(() => api<{ redemptions: AdminRedemption[] }>("/admin/redemptions"), []);
  const redemptions = result.data?.redemptions;
  return (
    <Stack gap={16}>
      <Heading level={1}>兌換紀錄</Heading>
      {result.error && <Alert tone="danger">{result.error}</Alert>}
      {!redemptions && !result.error && <Muted>載入中…</Muted>}
      {redemptions?.length === 0 && <Muted>目前沒有兌換紀錄。</Muted>}
      {redemptions && redemptions.length > 0 && (
        <Card>
          <Table head={["時間", "模擬會員", "品牌", "項目", "扣點數", "票券狀態", "核銷時間", "核銷門市", "票券編號"]}>
            {redemptions.map((row) => (
              <TableRow key={row.redemptionId}>
                <TableCell>{row.at.replace("T", " ")}</TableCell>
                <TableCell>{row.memberId}</TableCell>
                <TableCell>{row.brandName}</TableCell>
                <TableCell>{row.itemName}</TableCell>
                <TableCell>{row.pointsSpent} 點</TableCell>
                <TableCell>{ticketStatusLabels[row.status]}</TableCell>
                <TableCell>{row.usedAt ? row.usedAt.replace("T", " ") : "—"}</TableCell>
                <TableCell>{row.usedStoreName ?? "—"}</TableCell>
                <TableCell><code>{row.ticketId}</code></TableCell>
              </TableRow>
            ))}
          </Table>
        </Card>
      )}
    </Stack>
  );
}
