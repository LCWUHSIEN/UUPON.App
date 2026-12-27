import { useState } from "react";
import { posStateLabels } from "../../shared/purchase";
import { taskDecisionLabels, type PurchaseTaskDetail, type TaskCompletion } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { Alert, Button, Card, Fact, Facts, Field, Fieldset, Heading, Muted, Points, Select, SceneNote, Stack, Text, TextLink } from "../ui";
import { taskKinds, withVerb } from "./taskKind";
import { taskPlaces } from "./TaskPlaces";

export function PurchaseTask({ path, data, reload }: {
  path: string;
  data: PurchaseTaskDetail;
  reload: () => void;
}) {
  const [transactionId, setTransactionId] = useState("");
  const [completion, setCompletion] = useState<TaskCompletion>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const eligibility = completion ? "already-claimed" : data.eligibility;
  const options = data.transactions.map(({ id, amountNtd, storeName, occurredAt, used, state }) => ({
    value: id,
    label: `${id} · ${storeName} · NT$${amountNtd} · ${occurredAt.replace("T", " ")} · ${used ? "已用於發點" : posStateLabels[state]}`,
  }));

  async function submit() {
    setPending(true);
    setError("");
    try {
      setCompletion(await api<TaskCompletion>(`${path}/purchase`, { method: "POST", body: { transactionId } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "驗證失敗，請稍後再試");
      if (err instanceof ApiError && err.violations.some(({ code }) =>
        ["already-claimed", "quota-exhausted", "budget-insufficient", "purchase-already-used"].includes(code),
      )) reload();
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap={16}>
      <TextLink to={taskKinds.activity.path}>{withVerb("返回", "activity")}</TextLink>
      <Heading level={1}>{data.name}</Heading>
      <SceneNote>{data.copy}</SceneNote>
      <Card>
        <Stack>
          <Heading level={2}>模擬 POS</Heading>
          <Facts>
            <Fact label="獎勵"><Points>{data.reward ?? "—"} 點</Points></Fact>
            <Fact label="最低消費">NT${data.minSpend ?? "—"}</Fact>
            <Fact label="完成條件">{data.requirement}</Fact>
            <Fact label="活動期間">{data.startDate} 至 {data.endDate}</Fact>
            <Fact label="資格">{taskDecisionLabels[eligibility]}</Fact>
            {taskPlaces(data)}
          </Facts>
          <Text>點數餘額 {completion?.balance ?? data.balance} 點</Text>
          {completion && <Alert tone="ok">已取得 {completion.transaction.delta} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {data.transactions.filter(({ used }) => used).map(({ id }) =>
            <Muted key={id}>{id}：已用於發點</Muted>,
          )}
          {options.length === 0 ? <Muted>目前沒有可供選擇的模擬 POS 交易。</Muted> : (
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <Fieldset legend="模擬 POS 交易清單" disabled={pending || eligibility !== "eligible"}>
                <Stack>
                  <Field label="選擇交易">
                    <Select options={options} placeholder="請選擇" value={transactionId}
                      onChange={(event) => setTransactionId(event.target.value)} />
                  </Field>
                  <Button type="submit" variant="primary" disabled={!transactionId}>
                    {pending ? "驗證中…" : "驗證消費"}
                  </Button>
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
