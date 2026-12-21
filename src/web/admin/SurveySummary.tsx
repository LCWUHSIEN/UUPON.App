import { useState } from "react";
import type { SurveySummarySection } from "../../shared/survey-summary";
import { api } from "../api";
import { Alert, Badge, Button, Card, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

interface ResponseView { id: string; items: { question: string; answer: string }[] }
interface SummaryResult { ai: { provider: string; simulated: boolean }; sections: SurveySummarySection[] }

/** 問卷原文：去識別化，不含會員與時間。摘要失敗時仍可查看。 */
function RawResponses({ responses }: { responses: ResponseView[] }) {
  if (responses.length === 0) return <Muted>目前沒有問卷回覆。</Muted>;
  return (
    <Stack gap={6}>
      {responses.map((response, i) => (
        <Card key={response.id}>
          <Stack gap={4}>
            <strong>回覆 {i + 1}</strong>
            {response.items.map((item) => (
              <p key={item.question}>{item.question}：{item.answer || "（未填）"}</p>
            ))}
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}

export function SurveySummary({ campaignId }: { campaignId: string }) {
  const base = `/admin/campaigns/${encodeURIComponent(campaignId)}`;
  const raw = useLoad(() => api<{ responses: ResponseView[] }>(`${base}/survey-responses`), [base]);
  const summary = useLoad(() => api<SummaryResult>(`${base}/survey-summary`), [base]);
  const [open, setOpen] = useState<string | null>(null);
  const responses = raw.data?.responses ?? [];
  const byId = new Map(responses.map((r, i) => [r.id, { ...r, number: i + 1 }]));

  return (
    <Stack>
      <Card>
        <Stack>
          <h2>問卷摘要</h2>
          {summary.data?.ai.simulated && <Badge tone="warn">模擬 AI：只驗證操作流程，摘要內容不代表真實分析</Badge>}
          {summary.error && <Alert tone="warn">{summary.error}</Alert>}
          {!summary.data && !summary.error && <Muted>整理摘要中…</Muted>}
          {summary.data?.sections.length === 0 && <Muted>目前沒有文字回覆可摘要。</Muted>}
          {summary.data?.sections.map((section) => (
            <Stack key={section.question} gap={6}>
              <h3>{section.question}（{section.responseCount} 則回覆）</h3>
              {section.points.map((point) => {
                const key = `${section.question}|${point.text}`;
                return (
                  <Stack key={key} gap={4}>
                    <Row>
                      <span>{point.text}</span>
                      <Button onClick={() => setOpen(open === key ? null : key)}>
                        {open === key ? "收合原文" : `查看原文（${point.responseIds.length}）`}
                      </Button>
                    </Row>
                    {open === key && point.responseIds.map((id) => {
                      const response = byId.get(id);
                      const item = response?.items.find((i) => i.question === section.question);
                      return <Alert key={id} tone="ok">回覆 {response?.number}：{item?.answer}</Alert>;
                    })}
                  </Stack>
                );
              })}
            </Stack>
          ))}
        </Stack>
      </Card>
      <Card>
        <Stack>
          <h2>問卷原文（去識別化）</h2>
          {raw.error && <Alert tone="danger">{raw.error}</Alert>}
          {!raw.data && !raw.error && <Muted>載入中…</Muted>}
          {raw.data && <RawResponses responses={responses} />}
        </Stack>
      </Card>
    </Stack>
  );
}
