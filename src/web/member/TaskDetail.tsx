import { useState } from "react";
import { useParams } from "react-router-dom";
import { taskDecisionLabels, type PurchaseTaskDetail, type SurveyCompletion, type TaskDetail as TaskData, type TicketTaskDetail } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { SURVEY_TEXT_MAX } from "../../shared/templates";
import { Alert, Button, Card, Fact, Facts, Field, Fieldset, Heading, Loading, Muted, Points, Select, Stack, Text, TextArea, TextLink } from "../ui";
import { PurchaseTask } from "./PurchaseTask";
import { taskKinds, useTaskTab, withVerb } from "./taskKind";
import { TicketTask } from "./TicketTask";
import { taskPlaces } from "./TaskPlaces";
import { useLoad } from "../useLoad";

function MemberTask({ id }: { id: string }) {
  const path = `/member/tasks/${encodeURIComponent(id)}`;
  const task = useLoad(() => api<TaskData | PurchaseTaskDetail | TicketTaskDetail>(path), [path]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [pending, setPending] = useState(false);
  const [completion, setCompletion] = useState<SurveyCompletion>();
  const [error, setError] = useState("");
  const data = task.data;
  useTaskTab(data && ("kind" in data ? "activity" : "survey"));

  if (task.error) return <Alert tone="danger">{task.error}</Alert>;
  if (!data) return <Loading />;
  if ("kind" in data && data.kind === "ticket") return <TicketTask path={path} data={data} reload={task.reload} />;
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
      <TextLink to={taskKinds.survey.path}>{withVerb("返回", "survey")}</TextLink>
      <Heading level={1}>{data.name}</Heading>
      <Text>{data.copy}</Text>
      <Card>
        <Stack>
          <Facts>
            <Fact label="獎勵"><Points>{data.reward ?? "—"} 點</Points></Fact>
            <Fact label="完成條件">{data.requirement}</Fact>
            <Fact label="活動期間">{data.startDate} 至 {data.endDate}</Fact>
            <Fact label="資格">{taskDecisionLabels[eligibility]}</Fact>
            <Fact label="進度">{progress === "completed" ? "已完成" : "尚未完成"}</Fact>
            {taskPlaces(data)}
          </Facts>
          {completion && <Alert tone="ok">已取得 {completion.transaction.delta} 點，點數餘額 {completion.balance} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {eligibility === "eligible" && (
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <Fieldset legend="品牌問卷（模擬）" disabled={pending}>
                <Stack>
                  {data.questions.map(({ index, kind, text, options }) => kind === "text" ? (
                    <Stack key={index} gap={4}>
                      <Field label={text}>
                        <TextArea
                          rows={3}
                          maxLength={SURVEY_TEXT_MAX}
                          placeholder={`最多 ${SURVEY_TEXT_MAX} 字`}
                          value={answers[index] ?? ""}
                          onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
                        />
                      </Field>
                      <Muted>請不要填寫姓名、電話等個人資料。</Muted>
                    </Stack>
                  ) : (
                    <Field key={index} label={text}>
                      <Select
                        options={options}
                        placeholder="請選擇"
                        value={answers[index] ?? ""}
                        onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
                      />
                    </Field>
                  ))}
                  <Button type="submit" variant="primary">{pending ? "提交中…" : "提交問卷"}</Button>
                </Stack>
              </Fieldset>
            </form>
          )}
          <TextLink to="/points">查看點數取得紀錄</TextLink>
        </Stack>
      </Card>
    </Stack>
  );
}

export function TaskDetail() {
  const { id } = useParams();
  return id ? <MemberTask key={id} id={id} /> : <Alert tone="danger">找不到可參與的任務</Alert>;
}
