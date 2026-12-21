import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { taskDecisionLabels, type PurchaseTaskDetail, type SurveyCompletion, type TaskDetail as TaskData } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { SURVEY_TEXT_MAX } from "../../shared/templates";
import { Alert, Button, Card, Field, Fieldset, Muted, Select, Stack, TextArea } from "../ui";
import { PurchaseTask } from "./PurchaseTask";
import { useLoad } from "../useLoad";

function MemberTask({ id }: { id: string }) {
  const path = `/member/tasks/${encodeURIComponent(id)}`;
  const task = useLoad(() => api<TaskData | PurchaseTaskDetail>(path), [path]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [pending, setPending] = useState(false);
  const [completion, setCompletion] = useState<SurveyCompletion>();
  const [error, setError] = useState("");
  const data = task.data;

  if (task.error) return <Alert tone="danger">{task.error}</Alert>;
  if (!data) return <Muted>載入中…</Muted>;
  if ("kind" in data) return <PurchaseTask path={path} data={data} reload={task.reload} />;

  const progress = completion?.progress ?? data.progress;
  const eligibility = completion ? "already-claimed" : data.eligibility;
  const submit = async () => {
    setPending(true);
    setError("");
    try {
      setCompletion(await api<SurveyCompletion>(`${path}/survey`, {
        method: "POST",
        body: { answers: data.questions.map(({ index, kind }) => kind === "text"
          ? { questionIndex: index, text: answers[index] ?? "" }
          : { questionIndex: index, optionId: answers[index] ?? "" }) },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失敗，請稍後再試");
      if (err instanceof ApiError && err.violations.some(({ code }) => code !== "invalid-answers")) task.reload();
    } finally {
      setPending(false);
    }
  };

  return (
    <Stack gap={16}>
      <Link to="/tasks">返回任務中心</Link>
      <h1>{data.name}</h1>
      <p>{data.copy}</p>
      <Card>
        <Stack>
          <p>資格：{taskDecisionLabels[eligibility]}</p>
          <p>活動期間：{data.startDate} 至 {data.endDate}</p>
          <p>完成條件：{data.requirement}</p>
          <p>獎勵：{data.reward ?? "—"} 點</p>
          <p>進度：{progress === "completed" ? "已完成" : "尚未完成"}</p>
          {completion && <Alert tone="ok">已取得 {completion.transaction.delta} 點，點數餘額 {completion.balance} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {eligibility === "eligible" && (
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <Fieldset legend="品牌問卷（模擬）" disabled={pending}>
                <Stack>
                  {data.questions.some(({ kind }) => kind === "text") && (
                    <Muted>開放式題目請填寫簡短意見，請勿填寫姓名、電話、Email 等個人資料。</Muted>
                  )}
                  {data.questions.map(({ index, kind, text, options }) => (
                    <Field key={index} label={text}>
                      {kind === "text" ? (
                        <TextArea
                          rows={3}
                          maxLength={SURVEY_TEXT_MAX}
                          placeholder={`最多 ${SURVEY_TEXT_MAX} 字`}
                          value={answers[index] ?? ""}
                          onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
                        />
                      ) : (
                        <Select
                          options={options}
                          placeholder="請選擇"
                          value={answers[index] ?? ""}
                          onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
                        />
                      )}
                    </Field>
                  ))}
                  <Button type="submit" variant="primary">{pending ? "提交中…" : "提交問卷"}</Button>
                </Stack>
              </Fieldset>
            </form>
          )}
          <Link to="/points">查看點數取得紀錄</Link>
        </Stack>
      </Card>
    </Stack>
  );
}

export function TaskDetail() {
  const { id } = useParams();
  return id ? <MemberTask key={id} id={id} /> : <Alert tone="danger">找不到可參與的任務</Alert>;
}
