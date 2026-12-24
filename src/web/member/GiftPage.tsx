import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { giftRejectionLabels, type GiftPreview } from "../../shared/gift";
import { api } from "../api";
import { Alert, Button, ButtonLink, Card, Fact, Facts, Heading, Loading, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";

/** 好友打開贈送連結看到的頁面 */
export function GiftPage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const path = `/member/gifts/${encodeURIComponent(token)}`;
  const { data, error, reload } = useLoad(() => api<{ gift: GiftPreview }>(path), [path]);
  const [working, setWorking] = useState(false);
  const [claimError, setClaimError] = useState("");
  const gift = data?.gift;

  const claim = async () => {
    setWorking(true);
    setClaimError("");
    try {
      const { ticketId } = await api<{ ticketId: string }>(`${path}/claim`, { method: "POST" });
      navigate(`/tickets/${encodeURIComponent(ticketId)}`, { replace: true });
    } catch (e) {
      setClaimError((e as Error).message);
      setWorking(false);
      reload();
    }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!gift) return <Loading />;
  return (
    <Stack gap={16}>
      <Heading level={1}>{gift.from}送你一張票券</Heading>
      <Card>
        <Stack>
          <Heading level={2}>{gift.title}</Heading>
          {gift.message && <Text>「{gift.message}」</Text>}
          <Facts>
            <Fact label="品牌">{gift.brand.name}</Fact>
            <Fact label="適用門市">{gift.stores.map((s) => s.name).join("、")}</Fact>
            <Fact label="票券期限">{gift.ticketExpiresOn ? `${gift.ticketExpiresOn}（含當日）` : "沒有使用期限"}</Fact>
            <Fact label="領取期限">{gift.expiresAt.replace("T", " ")}</Fact>
          </Facts>
          {!gift.rejection && <Row><Button variant="primary" disabled={working} onClick={() => void claim()}>領取票券</Button></Row>}
        </Stack>
      </Card>
      {gift.claimedTicketId ? (
        <>
          <Alert tone="ok">你已經領取這張票券。</Alert>
          <Row><ButtonLink variant="primary" to={`/tickets/${encodeURIComponent(gift.claimedTicketId)}`}>查看票券</ButtonLink></Row>
        </>
      ) : gift.rejection ? (
        <Alert tone={gift.rejection === "gift-own" ? "info" : "warn"}>
          {giftRejectionLabels[gift.rejection]}
          {gift.rejection === "gift-own" && "要示範領取，請在最上方切換成另一位示範會員。"}
        </Alert>
      ) : claimError && <Alert tone="danger">{claimError}</Alert>}
    </Stack>
  );
}
