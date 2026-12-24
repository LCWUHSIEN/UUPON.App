import { useState } from "react";
import { ticketStatusLabels, type AdminRedemption } from "../../shared/redemption";
import { api } from "../api";
import { Badge, Button, Chips, Heading, Stack, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";
import { DataTable } from "./DataTable";

type Status = AdminRedemption["status"];
type Filter = "all" | Status;
const statuses = Object.keys(ticketStatusLabels) as Status[];
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "全部" },
  ...statuses.map((s) => ({ value: s, label: ticketStatusLabels[s] })),
];
const statusTone = { unused: "info", gifting: "warn", used: "ok", expired: "neutral" } as const;
const time = (at: string) => at.replace("T", " ");

export function RedemptionsPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const { data, error } = useLoad(() => api<{ redemptions: AdminRedemption[] }>("/admin/redemptions"), []);
  const rows = data?.redemptions.filter((r) => filter === "all" || r.status === filter);
  return (
    <Stack gap={16}>
      <Heading level={1}>兌換紀錄</Heading>
      <Chips label="票券狀態" value={filter} onChange={setFilter} items={filters} />
      <DataTable head={["時間", "模擬會員", "品牌", "項目", "扣點數", "票券狀態", "核銷時間", "核銷門市", "贈送", "票券編號"]} items={rows} error={error}
        empty={data?.redemptions.length === 0
          ? { title: "目前沒有兌換紀錄。", description: "會員在商城兌換票券後，就會出現在這裡。" }
          : { title: "沒有符合的兌換紀錄。", action: <Button onClick={() => setFilter("all")}>看全部紀錄</Button> }}>
        {(r) => (
          <TableRow key={r.redemptionId}>
            <TableCell nowrap>{time(r.at)}</TableCell>
            <TableCell nowrap>{r.memberId}</TableCell>
            <TableCell>{r.brandName}</TableCell>
            <TableCell wide>{r.itemName}</TableCell>
            <TableCell>{r.pointsSpent} 點</TableCell>
            <TableCell><Badge tone={statusTone[r.status]}>{ticketStatusLabels[r.status]}</Badge></TableCell>
            <TableCell nowrap>{r.usedAt ? time(r.usedAt) : "—"}</TableCell>
            <TableCell>{r.usedStoreName ?? "—"}</TableCell>
            <TableCell wide>{r.gift ? `${time(r.gift.at)} 由 ${r.gift.toMemberId} 領取` : "—"}</TableCell>
            <TableCell nowrap><code>{r.code}</code></TableCell>
          </TableRow>
        )}
      </DataTable>
    </Stack>
  );
}
