import { useState } from "react";
import { taskDecisionLabels, type PurchaseTaskDetail, type TaskCompletion } from "../../shared/task-verification";
import { api, ApiError } from "../api";
import { Alert, BackLink, CampaignPhoto, campaignImage, Card, Fact, Facts, Heading, Muted, Points, SceneNote, Stack, Text, TextLink } from "../ui";
import { RedeemPanel } from "./RedeemPanel";
import { giveawayFacts } from "../giveawayFacts";
import { taskKinds, withVerb } from "./taskKind";
import { taskPlaces } from "./TaskPlaces";

/** 消費任務：會員不必選交易，由伺服器帶入符合條件的模擬 POS 交易；能不能發點仍由伺服器檢查。 */
export function PurchaseTask({ path, data, reload }: {
  path: string;
  data: PurchaseTaskDetail;
  reload: () => void;
}) {
  const [completion, setCompletion] = useState<TaskCompletion>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const eligibility = completion ? "already-claimed" : data.eligibility;
  const purchase = data.redeemable;

  async function submit() {
    if (!purchase) return;
    setPending(true);
    setError("");
    try {
      setCompletion(await api<TaskCompletion>(`${path}/purchase`, { method: "POST", body: { transactionId: purchase.id } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "核銷失敗，請稍後再試");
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
            <Fact label="最低消費">NT${data.minSpend ?? "—"}</Fact>
            <Fact label="完成條件">{data.requirement}</Fact>
            <Fact label="活動期間">{data.startDate} 至 {data.endDate}</Fact>
            {giveawayFacts(data.giveaway)}
            <Fact label="資格">{taskDecisionLabels[eligibility]}</Fact>
            {eligibility === "eligible" && purchase && (
              <Fact label="這次消費">{purchase.storeName}，NT${purchase.amountNtd}，{purchase.occurredAt.replace("T", " ")}</Fact>
            )}
            {taskPlaces(data)}
          </Facts>
          <Text>點數餘額 {completion?.balance ?? data.balance} 點</Text>
          {completion && <Alert tone="ok">核銷成功，已取得 {completion.transaction.delta} 點。</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {eligibility !== "already-claimed" && (
            <RedeemPanel code={purchase?.id} codeName="消費編號" storeName={purchase?.storeName}
              working={pending} disabled={eligibility !== "eligible"} onConfirm={() => void submit()} />
          )}
          {eligibility === "eligible" && !purchase && <Muted>還沒有符合條件的消費。到適用門市消費後，再回來核銷。</Muted>}
          <TextLink to="/points">查看點數取得紀錄</TextLink>
        </Stack>
      </Card>
    </Stack>
  );
}
