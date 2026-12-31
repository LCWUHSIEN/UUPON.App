import { useState } from "react";
import { taskDecisionLabels, type TaskCompletion, type TicketTaskDetail } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { Alert, BackLink, CampaignPhoto, campaignImage, Button, ButtonLink, Card, Fact, Facts, Field, Fieldset, Heading, Muted, Points, Row, Select, SceneNote, Stack, Text, TextLink } from "../ui";
import { giveawayFacts } from "../giveawayFacts";
import { taskKinds, withVerb } from "./taskKind";
import { taskPlaces } from "./TaskPlaces";

/** 用票券紀錄完成的任務：選一筆核銷或贈送紀錄領取點數 */
export function TicketTask({ path, data, reload }: { path: string; data: TicketTaskDetail; reload: () => void }) {
  const [recordId, setRecordId] = useState("");
  const [completion, setCompletion] = useState<TaskCompletion>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const eligibility = completion ? "already-claimed" : data.eligibility;

  async function submit() {
    setPending(true);
    setError("");
    try {
      setCompletion(await api<TaskCompletion>(`${path}/ticket`, { method: "POST", body: { recordId } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "驗證失敗，請稍後再試");
      if (err instanceof ApiError && err.status === 409) reload();
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap={16}>
      <BackLink to={taskKinds.activity.path}>{withVerb("返回", "activity")}</BackLink>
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
            {taskPlaces(data)}
          </Facts>
          <Text>點數餘額 {completion?.balance ?? data.balance} 點</Text>
          {completion && <Alert tone="ok">已取得 {completion.transaction.delta} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {eligibility === "eligible" && data.records.length === 0 && <Muted>還沒有可以選擇的紀錄。先到商城兌換票券，或查看手上的票券。</Muted>}
          {eligibility === "eligible" && data.records.length > 0 && (
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <Fieldset legend="票券紀錄" disabled={pending}>
                <Stack>
                  <Field label="選擇紀錄">
                    <Select placeholder="請選擇" value={recordId} onChange={(event) => setRecordId(event.target.value)}
                      options={data.records.map(({ id, title, detail, occurredAt, used }) => ({
                        value: id, label: `${title} · ${detail} · ${occurredAt.replace("T", " ")}${used ? " · 已用於發點" : ""}`,
                      }))} />
                  </Field>
                  <Button type="submit" variant="primary" disabled={!recordId}>{pending ? "驗證中…" : "領取點數"}</Button>
                </Stack>
              </Fieldset>
            </form>
          )}
          <Row>
            <ButtonLink to="/tickets">我的票券</ButtonLink>
            <ButtonLink to="/rewards">前往商城</ButtonLink>
          </Row>
          <TextLink to="/points">查看點數取得紀錄</TextLink>
        </Stack>
      </Card>
    </Stack>
  );
}
