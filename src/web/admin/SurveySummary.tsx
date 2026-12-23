import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { EVIDENCE_PER_POINT, type SurveyResponses, type SurveyResponseView, type SurveySummary as Summary } from "../../shared/survey-summary";
import { api } from "../api";
import { Alert, Badge, Button, Card, Disclosure, Heading, Muted, Row, Stack, Table, TableCell, TableRow } from "../ui";
import { useLoad } from "../useLoad";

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
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Disclosure testId="survey-responses" isOpen={open} onOpenChange={setOpen}
      summary={`問卷原文（去識別化${data ? `，共 ${data.total.toLocaleString("en-US")} 則` : ""}）`}>
      <Stack>
        <Muted>不顯示會員、驗證編號與填寫時間；像電話、Email 的內容已遮蔽。</Muted>
        {error && <Alert tone="danger">{error}</Alert>}
        {!data && !error && <Muted>載入問卷回覆中…</Muted>}
        {data && (data.responses.length === 0 ? <Muted>目前沒有問卷回覆。</Muted> : <ResponseTable responses={data.responses} />)}
        {pages > 1 && (
          <Row>
            <Button disabled={page === 1} onClick={() => setPage(page - 1)}>上一頁</Button>
            <Muted>第 {page} 頁，共 {pages} 頁</Muted>
            <Button disabled={page === pages} onClick={() => setPage(page + 1)}>下一頁</Button>
          </Row>
        )}
      </Stack>
    </Disclosure>
  );
}

/** 問卷摘要與原文回查：摘要失敗時仍可查看原文（AGENTS.md R11）。 */
export function SurveySummary({ campaignId }: { campaignId: string }) {
  const base = `/admin/campaigns/${encodeURIComponent(campaignId)}`;
  const summary = useLoad(() => api<Summary>(`${base}/survey-summary`), [base]);
  const [open, setOpen] = useState<number[]>([]);
  const byId = new Map(summary.data?.evidence.map((r) => [r.id, r]));

  // 從活動清單的「查看摘要」進來時，內容載入後捲到摘要
  const { hash } = useLocation();
  const ready = Boolean(summary.data || summary.error);
  useEffect(() => {
    if (ready && hash === "#survey-summary") document.getElementById("survey-summary")?.scrollIntoView();
  }, [ready, hash]);

  return (
    <Stack>
      <Card testId="survey-summary">
        <Stack>
          <Heading level={2} id="survey-summary">問卷摘要</Heading>
          {summary.error && <Alert tone="warn">{summary.error}</Alert>}
          {!summary.data && !summary.error && <Muted>產生摘要中…</Muted>}
          {summary.data && (
            <>
              <Alert tone="warn">
                {summary.data.ai.simulated
                  ? "目前為模擬 AI（關鍵字對照），只驗證操作流程，不代表真實模型的成效。請逐項開啟原文覆核。"
                  : "由 AI 產生，請確認內容。請逐項開啟原文覆核。"}
              </Alert>
              <Muted>共 {summary.data.responseCount} 則去識別化回覆。選擇題的統計由平台計算，重點由 AI 歸納。</Muted>
              {summary.data.choices.map(({ question, counts }) => (
                <Table key={question} head={[question, "回答數"]}>
                  {counts.map(({ label, count }) => (
                    <TableRow key={label}>
                      <TableCell>{label}</TableCell>
                      <TableCell>{count}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              ))}
              {summary.data.points.length === 0 ? <Muted>目前沒有可摘要的文字回覆。</Muted> : (
                <Stack gap={8}>
                  <Heading level={3}>摘要重點</Heading>
                  {summary.data.points.map(({ title, responseIds }, i) => (
                    <Card key={i} testId={`summary-point-${i + 1}`}>
                      <Stack gap={8}>
                        <Row>
                          <strong>{title}</strong>
                          <Badge>{responseIds.length} 則</Badge>
                          <Button expanded={open.includes(i)}
                            onClick={() => setOpen(open.includes(i) ? open.filter((x) => x !== i) : [...open, i])}>
                            {open.includes(i) ? "收合原文" : `查看原文（${responseIds.length} 則）`}
                          </Button>
                        </Row>
                        {open.includes(i) && (
                          <>
                            {responseIds.length > EVIDENCE_PER_POINT && <Muted>先列出 {EVIDENCE_PER_POINT} 則，其餘請看下方的問卷原文。</Muted>}
                            <ResponseTable responses={responseIds.slice(0, EVIDENCE_PER_POINT).flatMap((id) => byId.get(id) ?? [])} />
                          </>
                        )}
                      </Stack>
                    </Card>
                  ))}
                </Stack>
              )}
            </>
          )}
        </Stack>
      </Card>
      {ready && <Responses key={String(Boolean(summary.error))} base={base} defaultOpen={Boolean(summary.error)} />}
    </Stack>
  );
}
