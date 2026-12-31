import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  distribution, tallyOpinions, type ChoiceTally, EVIDENCE_PER_POINT, opinionKindLabels, opinionKinds, type OpinionKind, type SurveyResponses, type SurveyResponseView, type SurveySummary as Summary,
} from "../../shared/survey-summary";
import { api } from "../api";
import { Alert, Badge, Button, Card, Chips, DistributionChart, Disclosure, Heading, Muted, Row, Stack, Table, TableCell, TableRow } from "../ui";
import { AiFailureDialog } from "../AiFailureDialog";
import { useLoad } from "../useLoad";
import { Pager } from "./Pager";

/** 問卷原文：一則回覆一列、一題一欄，方便上下比較同一題的回答 */
function ResponseTable({ responses }: { responses: SurveyResponseView[] }) {
  const questions = responses[0].answers.map((a) => a.question);
  return (
    <Table numbered head={["回覆", ...questions]}>
      {responses.map(({ id, number, answers }) => (
        <TableRow key={id} testId={`survey-response-${number}`}>
          <TableCell nowrap>#{number}</TableCell>
          {answers.map(({ answer }, i) => <TableCell key={i} wide={i > 0}>{answer}</TableCell>)}
        </TableRow>
      ))}
    </Table>
  );
}

/** 問卷原文：平常收合，一次看一頁；摘要失敗時直接展開，讓點鑽人員改看原文。 */
function Responses({ base, defaultOpen }: { base: string; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [page, setPage] = useState(1);
  const load = useLoad(() => api<SurveyResponses>(`${base}/survey-responses?page=${page}`), [base, page]);
  const { data, error } = load;
  return (
    <Disclosure testId="survey-responses" isOpen={open} onOpenChange={setOpen}
      summary={`問卷原文（去識別化${data ? `，共 ${data.total.toLocaleString("en-US")} 則` : ""}）`}>
      <Stack>
        <Muted>不顯示會員、驗證編號與填寫時間；像電話、Email 的內容已遮蔽。</Muted>
        {error && <Alert tone="danger">{error}</Alert>}
        {!data && !error && <Muted>載入問卷回覆中…</Muted>}
        {data && (data.responses.length === 0 ? <Muted>目前沒有問卷回覆。</Muted> : <ResponseTable responses={data.responses} />)}
        {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onChange={setPage} />}
      </Stack>
    </Disclosure>
  );
}

const kindTones = { complaint: "danger", suggestion: "warn", praise: "ok", other: "neutral" } as const;

/** 一組原文，按下才展開。摘要重點與未歸入重點的回覆共用。 */
function Evidence({ title, kind, share, ids, byId, testId }: {
  title: string;
  kind?: OpinionKind;
  share?: string;
  ids: string[];
  byId: Map<string, SurveyResponseView>;
  testId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card testId={testId}>
      <Stack gap={8}>
        <Row>
          {kind && <Badge tone={kindTones[kind]}>{opinionKindLabels[kind]}</Badge>}
          <strong>{title}</strong>
          {share && <Muted>{share}</Muted>}
          <Button expanded={open} onClick={() => setOpen(!open)}>{open ? "收合原文" : `查看原文（${ids.length} 則）`}</Button>
        </Row>
        {open && (
          <>
            {ids.length > EVIDENCE_PER_POINT && <Muted>先列出 {EVIDENCE_PER_POINT} 則，其餘請看下方的問卷原文。</Muted>}
            <ResponseTable responses={ids.slice(0, EVIDENCE_PER_POINT).flatMap((id) => byId.get(id) ?? [])} />
          </>
        )}
      </Stack>
    </Card>
  );
}

function Choices({ choices }: { choices: ChoiceTally[] }) {
  return choices.map(({ question, counts }, i) => (
    <DistributionChart key={i} title={question} initial="bar" unit="票" data={distribution(counts)} />
  ));
}

function FallbackChoices({ base }: { base: string }) {
  const { data, error } = useLoad(() => api<ChoiceTally[]>(`${base}/survey-choices`), [base]);
  if (error) return <Alert tone="warn">{error}</Alert>;
  return data ? <Choices choices={data} /> : <Muted>載入選擇題統計中…</Muted>;
}

/** 摘要重點：可依意見性質篩選；沒有歸入任何重點的回覆另外列出，讓點鑽人員檢查遺漏。 */
function SummaryPoints({ summary }: { summary: Summary }) {
  const [kind, setKind] = useState<OpinionKind | "all">("all");
  const { points, uncited, responseCount } = summary;
  const byId = new Map(summary.evidence.map((r) => [r.id, r]));
  const opinions = tallyOpinions(points);
  if (points.length === 0 && uncited.length === 0) return <Muted>目前沒有可摘要的文字回覆。</Muted>;
  const countOf = (k: OpinionKind) => points.filter((p) => p.kind === k).length;
  return (
    <Stack gap={8}>
      <DistributionChart title="意見性質分布" initial="pie" data={opinions} unit="個"
        caption={`共 ${opinions.responses} 則回覆、${opinions.total} 個意見。同一則回覆每提到一個重點算一個意見，未歸入重點的回覆不計。`} />
      <Heading level={3}>摘要重點</Heading>
      <Muted>依提到的回覆數由多到少排列。一則回覆可能提到多個重點，所以比例加總可能超過 100%。</Muted>
      <Chips label="意見性質" value={kind} onChange={setKind} items={[
        { value: "all", label: `全部（${points.length}）` },
        ...opinionKinds.filter((k) => countOf(k) > 0).map((k) => ({ value: k, label: `${opinionKindLabels[k]}（${countOf(k)}）` })),
      ]} />
      {points.map((p, i) => (kind === "all" || p.kind === kind) && (
        <Evidence key={i} testId={`summary-point-${i + 1}`} title={p.title} kind={p.kind} ids={p.responseIds} byId={byId}
          share={`${p.responseIds.length} 則，佔 ${Math.round((p.responseIds.length / responseCount) * 100)}%`} />
      ))}
      {uncited.length > 0
        ? <Evidence testId="summary-uncited" title="未歸入重點的回覆，請確認有沒有遺漏意見" ids={uncited} byId={byId} />
        : <Muted>所有文字回覆都已歸入重點。</Muted>}
    </Stack>
  );
}

/** 問卷摘要與原文回查：摘要失敗時仍可查看原文（AGENTS.md R11）。 */
export function SurveySummary({ campaignId }: { campaignId: string }) {
  // 重新產生時換 key，畫面回到「產生摘要中…」，展開與篩選也一併重設
  const [attempt, setAttempt] = useState(0);
  return <SummaryResult key={attempt} campaignId={campaignId} refresh={attempt > 0} onRefresh={() => setAttempt(attempt + 1)} />;
}

function SummaryResult({ campaignId, refresh, onRefresh }: { campaignId: string; refresh: boolean; onRefresh: () => void }) {
  const base = `/admin/campaigns/${encodeURIComponent(campaignId)}`;
  const summary = useLoad(() => api<Summary>(`${base}/survey-summary${refresh ? "?refresh=1" : ""}`), [base, refresh]);

  // 從活動清單的「查看摘要」進來時，內容載入後捲到摘要
  const { hash } = useLocation();
  const ready = Boolean(summary.data || summary.error);
  useEffect(() => {
    if (ready && !refresh && hash === "#survey-summary") document.getElementById("survey-summary")?.scrollIntoView();
  }, [ready, refresh, hash]);

  return (
    <Stack>
      <AiFailureDialog error={summary.failure} />
      <Card testId="survey-summary">
        <Stack>
          <Row align="between">
            <Heading level={2} id="survey-summary">問卷摘要</Heading>
            {ready && <Button onClick={onRefresh}>重新產生摘要</Button>}
          </Row>
          {summary.error && <Alert tone="warn">{summary.error}</Alert>}
          {summary.error && <FallbackChoices base={base} />}
          {!summary.data && !summary.error && <Muted>產生摘要中…</Muted>}
          {summary.data && (
            <>
              <Alert tone="warn">
                {summary.data.ai.simulated
                  ? "目前為模擬 AI（關鍵字對照），只驗證操作流程，不代表真實模型的成效。請逐項開啟原文覆核。"
                  : "由 AI 產生，請確認內容。請逐項開啟原文覆核。"}
              </Alert>
              <Muted>共 {summary.data.responseCount} 則去識別化回覆。圖表數字由平台計算，重點由 AI 歸納。</Muted>
              <Choices choices={summary.data.choices} />
              <SummaryPoints summary={summary.data} />
            </>
          )}
        </Stack>
      </Card>
      {ready && <Responses key={String(Boolean(summary.error))} base={base} defaultOpen={Boolean(summary.error)} />}
    </Stack>
  );
}
