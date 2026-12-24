import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { birthdayGiftRejectionLabels, type BirthdayGift } from "../../shared/birthday";
import { api } from "../api";
import { Alert, Button, ButtonLink, Card, Heading, Loading, Muted, Points, Row, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import type { MemberOutletContext } from "./taskKind";

/** 生日禮：生日當月按一次領取點數 */
export function BirthdayPage() {
  const { reloadNotices } = useOutletContext<MemberOutletContext>();
  const { data, error, reload } = useLoad(() => api<{ gift: BirthdayGift }>("/member/birthday-gift"), []);
  const [balance, setBalance] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [claimError, setClaimError] = useState("");
  const gift = data?.gift;

  const claim = async () => {
    setWorking(true);
    setClaimError("");
    try {
      setBalance((await api<{ balance: number }>("/member/birthday-gift/claim", { method: "POST" })).balance);
      reloadNotices();
    } catch (e) {
      setClaimError((e as Error).message);
    }
    setWorking(false);
    reload();
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!gift) return <Loading />;
  const claimed = balance !== null || gift.rejection === "birthday-gift-claimed";
  return (
    <Stack gap={16}>
      <Heading level={1}>生日禮</Heading>
      {(claimed || !gift.rejection) && (
        <Card balance>
          <Stack>
            <Heading level={2}>生日快樂！</Heading>
            <Text>送你 <Points size="lg">{gift.points} 點</Points></Text>
            {!claimed && gift.expiresOn && <Muted>領取期限：{gift.expiresOn}（含當日），每年一次。</Muted>}
            {!claimed && <Row><Button variant="primary" disabled={working} onClick={() => void claim()}>領取 {gift.points} 點</Button></Row>}
          </Stack>
        </Card>
      )}
      {claimError && !claimed && <Alert tone="danger">{claimError}</Alert>}
      {balance !== null ? <Alert tone="ok">已領取，點數餘額 {balance} 點。</Alert>
        : gift.rejection && <Alert tone="info">{birthdayGiftRejectionLabels[gift.rejection]}</Alert>}
      {claimed && <Row><ButtonLink variant="primary" to="/rewards">去商城看看</ButtonLink><ButtonLink to="/points">點數紀錄</ButtonLink></Row>}
    </Stack>
  );
}
