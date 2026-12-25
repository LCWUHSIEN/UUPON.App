import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { addMonths, layoutWeek, monthWeeks } from "../../shared/calendar";
import { reviewPeriod } from "../../shared/campaign";
import { weekdayLabels } from "../../shared/hours";
import { canEdit, statusLabels } from "../../shared/lifecycle";
import { can } from "../../shared/roles";
import { effectivePublishDate, type Schedule } from "../../shared/schedule";
import { api, type Brand, type CampaignListItem } from "../api";
import { statusLabel, statusTone } from "../labels";
import { Alert, Badge, Button, ButtonLink, Card, Chips, Empty, Heading, Loading, Modal, MonthCalendar, Muted, RecordList, RecordRow, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import { CampaignPeriod } from "./CampaignPeriod";
import { toDraft } from "./draft";
import { useOperator } from "./operator";

/** 依發布日到結束日，把活動排在月曆上；點活動可以改日期 */
export function CampaignCalendar() {
  const mayEdit = can(useOperator().role, "campaign-edit");
  const [params] = useSearchParams();
  const planId = params.get("plan");
  const [scope, setScope] = useState<"plan" | "all">(planId ? "plan" : "all");
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const page = useLoad(async () => {
    const [list, brands, settings] = await Promise.all([
      api<{ campaigns: CampaignListItem[] }>("/admin/campaigns"),
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ displayTime: string }>("/settings"),
    ]);
    // 取消與下架的活動不會再佔用時間
    return { campaigns: list.campaigns.filter((c) => c.status !== "cancelled" && c.status !== "taken-down"), brands: brands.items, today: settings.displayTime.slice(0, 10) };
  }, []);
  if (page.error) return <Alert tone="danger">{page.error}</Alert>;
  if (!page.data) return <Loading />;

  const { today, brands } = page.data;
  const shown = page.data.campaigns.filter((c) => scope === "all" || c.planId === planId);
  const dated = shown.flatMap((c) => {
    const from = effectivePublishDate(c);
    return from && c.endDate ? [{ campaign: c, id: c.id, from, to: c.endDate }] : [];
  }).sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id));
  const undated = shown.filter((c) => !dated.some((d) => d.id === c.id));
  // 剛產生的一批從最早的活動開始看
  const month = chosenMonth ?? (scope === "plan" && dated[0] ? dated[0].from : today).slice(0, 7);
  const inMonth = dated.filter((d) => d.from < `${addMonths(month, 1)}-01` && d.to >= `${month}-01`);
  const brandName = (id: string | null) => brands.find((b) => b.id === id)?.name ?? "未選擇品牌";
  const labelOf = (c: CampaignListItem) => `${c.name || "（未命名）"}・${statusLabel(c.displayStatus)}`;
  const [year, monthNumber] = month.split("-").map(Number);
  const selected = shown.find((c) => c.id === picked);

  const actionOf = (c: CampaignListItem) => (canEdit(c.status) && mayEdit ? "查看或改期" : "查看");

  const rows = (items: CampaignListItem[]) => (
    <RecordList>
      {items.map((c) => (
        <RecordRow key={c.id} end={<Button name={`${actionOf(c)}：${c.name || "（未命名）"}`} onClick={() => setPicked(c.id)}>{actionOf(c)}</Button>}>
          <Stack gap={4}>
            <Row><Text strong>{c.name || "（未命名）"}</Text><Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge></Row>
            <Muted>{effectivePublishDate(c) ?? "未填寫"} – {c.endDate ?? "未填寫"}・{brandName(c.brandId)}</Muted>
          </Stack>
        </RecordRow>
      ))}
    </RecordList>
  );

  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>活動月曆</Heading>
        <ButtonLink to="/admin">活動清單</ButtonLink>
      </Row>
      {planId && <Chips label="顯示範圍" value={scope} onChange={(v) => { setScope(v); setMonth(null); }} items={[{ value: "plan", label: "這次產生的" }, { value: "all", label: "全部活動" }]} />}
      <Card>
        <Stack>
          <Row align="between">
            <Heading level={2}>{year} 年 {monthNumber} 月</Heading>
            <Row>
              <Button onClick={() => setMonth(addMonths(month, -1))}>上個月</Button>
              <Button onClick={() => setMonth(today.slice(0, 7))}>這個月</Button>
              <Button onClick={() => setMonth(addMonths(month, 1))}>下個月</Button>
            </Row>
          </Row>
          <Row>
            {(["pending", "scheduled", "published", "draft"] as const).map((s) => <Badge key={s} tone={statusTone[s]}>{statusLabels[s]}</Badge>)}
            <Muted>從發布日排到結束日。點活動可以查看，草稿與待審核的可以改期。</Muted>
          </Row>
          <MonthCalendar label={`${year} 年 ${monthNumber} 月的活動`} weekdays={weekdayLabels.map(String)} onPick={setPicked}
            weeks={monthWeeks(month).map((week) => ({
              days: week.map((date) => ({ date, day: Number(date.slice(8)), outside: !date.startsWith(month), today: date === today })),
              bars: layoutWeek(week, dated).map((bar) => {
                const { campaign } = dated.find((d) => d.id === bar.id)!;
                return { ...bar, label: labelOf(campaign), tone: statusTone[campaign.displayStatus] };
              }),
            }))}
            list={inMonth.length > 0 ? rows(inMonth.map((d) => d.campaign)) : <Empty title="這個月沒有活動。" />} />
        </Stack>
      </Card>
      {undated.length > 0 && (
        <Card>
          <Heading level={2}>還沒有完整日期</Heading>
          {rows(undated)}
        </Card>
      )}
      {selected && <CampaignDialog key={selected.id} campaign={selected} brand={brandName(selected.brandId)} today={today}
        onClose={() => setPicked(null)} onSaved={() => { setPicked(null); page.reload(); }} />}
    </Stack>
  );
}

function CampaignDialog({ campaign, brand, today, onClose, onSaved }: {
  campaign: CampaignListItem; brand: string; today: string; onClose: () => void; onSaved: () => void;
}) {
  const op = useOperator();
  const [period, setPeriod] = useState<Schedule>({ publishDate: campaign.publishDate, startDate: campaign.startDate, endDate: campaign.endDate });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = canEdit(campaign.status) && can(op.role, "campaign-edit");
  const invalid = !period.startDate || !period.endDate || reviewPeriod(period, campaign.templateId, today).length > 0;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/campaigns/${campaign.id}`, { method: "PUT", operator: op, body: { actor: op.name, draft: { ...toDraft(campaign), ...period } } });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <Modal title={campaign.name || "（未命名）"} isOpen busy={busy} onClose={onClose}>
      <Row><Badge tone={statusTone[campaign.displayStatus]}>{statusLabel(campaign.displayStatus)}</Badge><Muted>{brand}</Muted></Row>
      {editable ? (
        <CampaignPeriod value={period} onChange={(patch) => setPeriod({ ...period, ...patch })} templateId={campaign.templateId} quota={campaign.quota} today={today} />
      ) : (
        <>
          <Text>{effectivePublishDate(campaign)} 發布，{campaign.startDate} – {campaign.endDate}</Text>
          {campaign.displayStatus === "scheduled" && <Muted>已排程的活動要先取消排程才能改期，請到活動頁操作。</Muted>}
        </>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <Row>
        {editable && <Button variant="primary" disabled={busy || invalid} onClick={() => void save()}>儲存日期</Button>}
        <ButtonLink to={`/admin/campaigns/${campaign.id}`}>{campaign.status === "pending" ? "查看並審核" : "查看活動"}</ButtonLink>
      </Row>
    </Modal>
  );
}
