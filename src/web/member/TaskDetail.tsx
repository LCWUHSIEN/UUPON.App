import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { readSurveyFilters, surveyFilterQuery } from "../../shared/survey-list";
import { taskDecisionLabels, type PurchaseTaskDetail, type SurveyCompletion, type TaskDetail as TaskData, type TicketTaskDetail } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { SurveyQuestions } from "../SurveyQuestions";
import { Alert, BackLink, CampaignPhoto, campaignImage, Button, Card, Fact, Facts, Fieldset, Heading, Loading, Points, SceneNote, Stack, TextLink } from "../ui";
import { PurchaseTask } from "./PurchaseTask";
import { giveawayFacts } from "../giveawayFacts";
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
  // 從篩選過的 U 問卷進來時，網址帶著條件，返回時還原
  const [params] = useSearchParams();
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
      <BackLink to={`${taskKinds.survey.path}${surveyFilterQuery(readSurveyFilters(params))}`}>{withVerb("返回", "survey")}</BackLink>
      <Heading level={1}>{data.name}</Heading>
      <CampaignPhoto src={campaignImage(data.campaignId, data.photoUrl, data.brandPhotoUrl, data.categoryId)} />
      <SceneNote>{data.copy}</SceneNote>
      <Card>
        <Stack>
          <Facts>
            <Fact label="獎勵"><Points>{data.reward ?? "—"} 點</Points></Fact>
            <Fact label="完成條件">{data.requirement}</Fact>
            <Fact label="活動期間">{data.startDate} 至 {data.endDate}</Fact>
            {giveawayFacts(data.giveaway)}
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
                  <SurveyQuestions questions={data.questions} answers={answers} onChange={setAnswers} />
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
