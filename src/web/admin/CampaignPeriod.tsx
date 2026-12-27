import type { ReactNode } from "react";
import { addDays, periodDays, periodPresets, publishPlan, type Schedule } from "../../shared/schedule";
import { reviewPeriod } from "../../shared/campaign";
import { Alert, Button, Field, FieldRow, Input, Muted, Row, Stack } from "../ui";

/** 發布日、開始日與結束日。填寫時就提示不符合規則的地方，不必等到送出。 */
export function CampaignPeriod({ value, onChange, templateId, quota, today, children }: {
  value: Schedule;
  onChange: (patch: Partial<Schedule>) => void;
  templateId: string | null;
  quota: number | null;
  /** 展示時間的日期；還沒載入時是 null */
  today: string | null;
  /** 和日期放在同一排的其他欄位 */
  children?: ReactNode;
}) {
  const { publishDate, startDate, endDate } = value;
  const days = startDate && endDate && startDate <= endDate ? periodDays(startDate, endDate) : null;
  const problems = today ? reviewPeriod(value, templateId, today).map((v) => v.message) : [];
  const passed = today !== null && startDate !== null && startDate < today;
  return (
    <Stack>
      <FieldRow>
        <Field label="發布日（選填）">
          <Input type="date" value={publishDate ?? ""} onChange={(e) => onChange({ publishDate: e.target.value || null })} />
        </Field>
        <Field label="開始日" required>
          <Input type="date" value={startDate ?? ""} onChange={(e) => onChange({ startDate: e.target.value || null })} />
        </Field>
        <Field label="結束日" required>
          <Input type="date" value={endDate ?? ""} onChange={(e) => onChange({ endDate: e.target.value || null })} />
        </Field>
        {children}
      </FieldRow>
      <Row>
        <Muted>從開始日算起：</Muted>
        {periodPresets.map((n) => (
          <Button key={n} disabled={!startDate} onClick={() => startDate && onChange({ endDate: addDays(startDate, n - 1) })}>{n} 天</Button>
        ))}
      </Row>
      <Muted>發布日是會員開始看得到的日期，開始日才可以參加。沒有填寫發布日時，開始日當天發布。</Muted>
      {days !== null && (
        <Muted>共 {days} 天{quota ? `，平均每天約 ${Math.max(1, Math.round(quota / days))} 個名額` : ""}。{today && !passed && `核准後${publishPlan(value, today)}。`}</Muted>
      )}
      {problems.length > 0 && <Alert tone="warn" items={problems}>期間需要修正：</Alert>}
      {passed && problems.length === 0 && <Alert tone="warn">開始日已過，核准時要選擇今天開始或整段順延。</Alert>}
    </Stack>
  );
}
