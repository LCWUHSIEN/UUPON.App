import { useRef, useState } from "react";
import { ASSISTANT_HISTORY_TURNS, assistantExamples, assistantToolLabels, type AssistantReply, type AssistantTurn } from "../../shared/assistant";
import type { PointSummary } from "../../shared/points";
import { AiFailureDialog } from "../AiFailureDialog";
import { api } from "../api";
import { Alert, Button, Card, Fact, Facts, Field, Heading, Input, Muted, RecordList, RecordRow, Row, Stack, Text, TileGrid } from "../ui";
import { useLoad } from "../useLoad";
import { RedemptionCard } from "./RedemptionCard";

type Location = string | { lat: number; lng: number };
interface Turn { question: string; reply: AssistantReply }

/** 真實 AI 回答後的追問範例；模擬 AI 只能回答固定範例，所以不顯示 */
const followUps = ["有沒有近一點的？", "可以在同一家店領齊嗎？", "至少留 50 點"];

const toHistory = ({ question, reply }: Turn): AssistantTurn => ({
  question, reply: reply.message, itemIds: reply.offers.map((o) => o.item.id),
  combos: reply.combos.map((c) => c.lines.map(({ itemId, quantity }) => ({ itemId, quantity }))),
});

function ComboCard({ combo, index }: { combo: AssistantReply["combos"][number]; index: number }) {
  return (
    <Card testId={`combo-${index + 1}`}>
      <Heading level={3}>組合 {index + 1}</Heading>
      <RecordList>
        {combo.lines.map((l) => <RecordRow key={l.itemId} end={<span>{l.subtotal} 點</span>}>{l.title} × {l.quantity}</RecordRow>)}
      </RecordList>
      <Facts>
        <Fact label="扣除點數"><strong>{combo.total} 點</strong></Fact>
        <Fact label="提問時餘額">{combo.balance} 點</Fact>
        <Fact label="兌換後餘額">{combo.balanceAfter} 點</Fact>
        <Fact label="領取門市">{combo.sameStores.length ? `${combo.sameStores.join("、")}，可一次領齊` : "要到不同門市領取"}</Fact>
      </Facts>
    </Card>
  );
}

/**
 * 兌換助理（ADR 0019）：會員自由提問與追問，AI 決定要查什麼。對話只留在這個畫面。
 * 只有最新一則回答附上可以兌換的卡片，兌換由會員在對話框確認。
 */
export function RedemptionAssistant({ initialText = "", location, onTalking, onRedeemed, onKeyword }: {
  /** 先填好的提問，不會自動送出 */
  initialText?: string;
  location: Location;
  /** 開始或結束對話，讓外層隱藏或顯示附近清單 */
  onTalking: (talking: boolean) => void;
  onRedeemed: () => void;
  onKeyword: (text: string) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState(initialText.slice(0, 200));
  const [asking, setAsking] = useState<string | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const attempt = useRef(0);
  const assistant = useLoad(() => api<{ ai: { simulated: boolean } }>("/member/assistant"), []);
  const points = useLoad(() => api<PointSummary>("/member/points"), []);
  const simulated = assistant.data?.ai.simulated;

  async function ask(question: string) {
    if (!question || asking !== null) return;
    const current = ++attempt.current;
    setText(question);
    setAsking(question);
    setFailure(null);
    onTalking(true);
    try {
      const reply = await api<AssistantReply>("/member/assistant", {
        method: "POST", body: { location, question, history: turns.slice(-ASSISTANT_HISTORY_TURNS).map(toHistory) },
      });
      if (current !== attempt.current) return; // 等待時已重新開始
      setTurns((list) => [...list, { question, reply }]);
      setText("");
      points.reload();
    } catch (error) {
      if (current !== attempt.current) return;
      setFailure(error as Error);
      if (turns.length === 0) onTalking(false);
    }
    setAsking(null);
  }
  const restart = () => {
    attempt.current++;
    setTurns([]);
    setText("");
    setAsking(null);
    setFailure(null);
    onTalking(false);
  };
  const byKeyword = () => {
    const keyword = text.trim();
    restart();
    setText(keyword);
    onKeyword(keyword);
  };
  const suggestions = simulated || turns.length === 0 ? assistantExamples : followUps;

  return (
    <Stack>
      {simulated !== undefined && (
        <Alert tone="warn">
          {simulated
            ? "目前為模擬 AI，只能回答下面的範例提問，只驗證操作流程，不代表真實模型的成效。"
            : "回答由 AI 產生，請確認內容。點數、距離與組合由平台計算，兌換前會請你確認。"}
        </Alert>
      )}
      {turns.map(({ question, reply }, i) => {
        const latest = i === turns.length - 1;
        return (
          <Stack key={i}>
            <Text strong>你：{question}</Text>
            <Card testId={latest ? "assistant-reply" : undefined}>
              <Text>{reply.message}</Text>
              <Stack gap={6}>
                {reply.used.length > 0 && <Muted>查了：{reply.used.map((tool) => assistantToolLabels[tool]).join("、")}</Muted>}
                {!latest && reply.offers.length > 0 && <Muted>推薦過：{reply.offers.map((o) => o.item.title).join("、")}</Muted>}
              </Stack>
            </Card>
            {latest && reply.combos.length > 0 && <Muted>組合的品項、份數與點數以平台計算卡片為準。</Muted>}
            {latest && reply.combos.map((combo, n) => <ComboCard key={combo.id} combo={combo} index={n} />)}
            {latest && reply.offers.length > 0 && (
              <TileGrid>
                {reply.offers.map(({ item, store }) => (
                  // 同一品項可以換好幾份，所以已有票券時仍提供兌換
                  <RedemptionCard key={item.id} item={item} balance={points.data?.balance} nearby={{ store, ticketId: null }}
                    quote={{ data: points.data, error: points.error, reload: () => { points.reload(); onRedeemed(); } }} />
                ))}
              </TileGrid>
            )}
          </Stack>
        );
      })}
      {asking !== null && (
        <Stack gap={6}>
          <Text strong>你：{asking}</Text>
          <Alert tone="info">助理正在理解你的需求並查詢平台資料，通常需要幾秒到半分鐘。</Alert>
        </Stack>
      )}
      <AiFailureDialog error={failure}><Button variant="primary" onClick={byKeyword}>改用關鍵字搜尋</Button></AiFailureDialog>
      {failure && <Alert tone="danger">{failure.message}</Alert>}

      <form onSubmit={(event) => { event.preventDefault(); void ask(text.trim()); }}>
        <Stack>
          <Field label={turns.length ? "繼續追問" : "想怎麼用點數？"}>
            <Input value={text} maxLength={200} placeholder="例如：下班想吃點東西，不要太甜" onChange={(e) => setText(e.target.value)} />
          </Field>
          <Row>
            <Button type="submit" variant="primary" disabled={asking !== null || !text.trim()}>問助理</Button>
            <Button disabled={asking !== null || !text.trim()} onClick={byKeyword}>用關鍵字搜尋</Button>
            {(turns.length > 0 || asking !== null) && <Button onClick={restart}>重新開始</Button>}
          </Row>
        </Stack>
      </form>
      <Stack gap={6}>
        <Muted>可以這樣問</Muted>
        <Row>{suggestions.map((q) => <Button key={q} disabled={asking !== null} onClick={() => void ask(q)}>{q}</Button>)}</Row>
      </Stack>
    </Stack>
  );
}
