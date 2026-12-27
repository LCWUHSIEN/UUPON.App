import { SURVEY_TEXT_MAX, type SurveyQuestion } from "../shared/templates";
import { Field, Muted, RadioGroup, Stack, TextArea } from "./ui";

/** 問卷題目與作答欄位。會員端作答與管理端的會員端預覽共用，兩邊看到的一定相同。 */
export function SurveyQuestions({ questions, answers, onChange }: {
  questions: readonly SurveyQuestion[];
  answers: Record<number, string>;
  onChange: (answers: Record<number, string>) => void;
}) {
  return (
    <>
      {questions.map(({ index, kind, text, options }) => kind === "text" ? (
        <Stack key={index} gap={4}>
          <Field label={text}>
            <TextArea rows={3} maxLength={SURVEY_TEXT_MAX} placeholder={`最多 ${SURVEY_TEXT_MAX} 字`} value={answers[index] ?? ""}
              onChange={(event) => onChange({ ...answers, [index]: event.target.value })} />
          </Field>
          <Muted>請不要填寫姓名、電話等個人資料。</Muted>
        </Stack>
      ) : (
        <RadioGroup key={index} legend={text} options={options} value={answers[index] ?? ""}
          onChange={(value) => onChange({ ...answers, [index]: value })} />
      ))}
    </>
  );
}
