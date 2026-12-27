import { useState } from "react";
import { Badge, BulletList, Button, Modal, Row, Text } from "../ui";

/** 產生後由誰核准：預設一律人工審核。改用自動發布要再確認一次，而且只對這一次產生有效。 */
export function AutoPublishChoice({ value, onChange, rules }: { value: boolean; onChange: (value: boolean) => void; rules: string[] }) {
  const [asking, setAsking] = useState(false);
  const answer = (next: boolean) => { onChange(next); setAsking(false); };
  return (
    <>
      <Row><Badge tone={value ? "warn" : "ok"}>{value ? "這次自動發布" : "全部人工審核"}</Badge></Row>
      <Text>{value
        ? "內容明確又通過審核規則的活動，這次會由系統直接核准並發布，不經人工審核。"
        : "AI 產生的活動都會進入待審核，由你核准並發布或退回。"}</Text>
      <Row>{value
        ? <Button onClick={() => onChange(false)}>改回人工審核</Button>
        : <Button onClick={() => setAsking(true)}>這次改用自動發布…</Button>}</Row>
      <Modal title="這次要自動發布嗎？" isOpen={asking} onClose={() => setAsking(false)}>
        <Text>內容明確又通過審核規則的活動，會由系統直接核准並發布，不經人工審核。活動紀錄會標明是系統自動發布。</Text>
        <BulletList items={[...rules, "只對這一次產生的活動有效，發布後隨時可以下架。"]} />
        <Row align="end">
          <Button onClick={() => answer(false)}>維持人工審核</Button>
          <Button variant="danger" onClick={() => answer(true)}>確認自動發布</Button>
        </Row>
      </Modal>
    </>
  );
}
