import { useState } from "react";
import type { Campaign } from "../api";
import { daysBetween, effectivePublishDate, periodDays } from "../../shared/schedule";
import { RECENT_RECORDS, taskDecisionLabels, type CampaignParticipation } from "../../shared/task-verification";
import { statusLabel } from "../labels";
import { Card, Disclosure, Fact, Facts, Heading, Muted, Stack, Stat, Stats, Table, TableCell, TableRow } from "../ui";

const number = (n: number) => n.toLocaleString("en-US");

/** 活動還剩多久，依展示時間計算 */
function remaining({ displayStatus, startDate, endDate, ...c }: Campaign, today: string): { value: string; note: string; ratio?: number } {
  if (displayStatus === "scheduled") {
    const publishDate = effectivePublishDate({ startDate, endDate, publishDate: c.publishDate })!;
    return { value: `${daysBetween(today, publishDate)} 天後發布`, note: `${publishDate} 起會員看得到` };
  }
  if (displayStatus === "published-not-started") return { value: `${daysBetween(today, startDate!)} 天後開始`, note: `${startDate} 起可以參加` };
  if (displayStatus !== "published") return { value: statusLabel(displayStatus), note: `活動期間到 ${endDate}` };
  const left = daysBetween(today, endDate!);
  return { value: left === 0 ? "最後一天" : `${left} 天`, note: `${endDate} 結束`, ratio: daysBetween(startDate!, today) / periodDays(startDate!, endDate!) };
}

/** 參與概況：完成人數、已發點數與剩餘時間，放在已發布活動的最上方 */
export function ParticipationStats({ campaign, today, data: { passed, quota, issuedPoints, budget } }: {
  campaign: Campaign; today: string; data: CampaignParticipation;
}) {
  return (
    <Stats label="參與概況" testId="participation">
      <Stat label="完成人數" value={number(passed)} ratio={quota && passed / quota}
        note={quota === null ? "沒有設定名額" : `名額 ${number(quota)} 人，還剩 ${number(Math.max(0, quota - passed))} 人`} />
      <Stat label="已發點數" value={number(issuedPoints)} ratio={budget && issuedPoints / budget}
        note={budget === null ? "沒有設定預算" : `預算 ${number(budget)} 點，已用 ${Math.round((issuedPoints / budget) * 100)}%`} />
      <Stat label="剩餘時間" {...remaining(campaign, today)} />
    </Stats>
  );
}

/** 任務驗證紀錄：未通過的次數與原因；最近幾筆紀錄平常收合，需要核對時才展開。 */
export function VerificationRecords({ data: { rejections, recent }, isPurchase }: { data: CampaignParticipation; isPurchase: boolean }) {
  const [open, setOpen] = useState(false);
  const rejected = rejections.reduce((sum, { count }) => sum + count, 0);
  return (
    <Card testId="verification-records">
      <Stack>
        <Heading level={2}>任務驗證紀錄</Heading>
        <Facts wide>
          <Fact label="未通過">{number(rejected)} 次</Fact>
          {rejections.length > 0 && (
            <Fact label="未通過原因">{rejections.map(({ reason, count }) => `${taskDecisionLabels[reason]}（${number(count)} 次）`).join("、")}</Fact>
          )}
        </Facts>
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
    </Card>
  );
}
