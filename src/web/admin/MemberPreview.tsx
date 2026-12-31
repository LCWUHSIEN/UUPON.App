import { useState } from "react";
import type { CampaignDraft } from "../../shared/campaign";
import { getTaskTemplate } from "../../shared/templates";
import { giveawayFacts } from "../giveawayFacts";
import { SurveyQuestions } from "../SurveyQuestions";
import { CampaignPhoto, Button, Fact, Facts, Fieldset, Modal, Muted, Points, Row, Stack, Text } from "../ui";

/** 會員端預覽：審核前先看會員會看到的獎勵、完成條件與問卷題目。表單還沒儲存的修改也會反映。 */
export function MemberPreview({ draft, image }: { draft: CampaignDraft; image?: string }) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const template = getTaskTemplate(draft.templateId);
  if (!template) return null;
  const questions = template.survey?.questions(draft.templateFields) ?? [];
  const close = () => { setOpen(false); setAnswers({}); };
  return (
    <>
      <Row><Button onClick={() => setOpen(true)}>會員端預覽</Button></Row>
      <Modal title={draft.name || "（未命名）"} isOpen={open} onClose={close}>
        <Muted>會員端預覽：可以試選，不會送出答案。</Muted>
        <CampaignPhoto src={image} />
        {draft.copy && <Text>{draft.copy}</Text>}
        <Facts>
          <Fact label="獎勵"><Points>{draft.reward ?? "—"} 點</Points></Fact>
          <Fact label="完成條件">{template.requirement(draft.templateFields)}</Fact>
          <Fact label="活動期間">{draft.startDate ?? "未填寫"} 至 {draft.endDate ?? "未填寫"}</Fact>
          {giveawayFacts(draft.giveaway)}
        </Facts>
        {questions.length > 0 && <Fieldset><Stack><SurveyQuestions questions={questions} answers={answers} onChange={setAnswers} /></Stack></Fieldset>}
        <Row align="end"><Button onClick={close}>關閉預覽</Button></Row>
      </Modal>
    </>
  );
}
