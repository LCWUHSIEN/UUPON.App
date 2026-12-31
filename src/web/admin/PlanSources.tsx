import { originLabels, sourceFieldIds, sourceFieldLabels, type FieldSources, type Origin } from "../../shared/campaign-sources";
import { Badge, Fact, Facts, Row, Text, type Tone } from "../ui";

const originTone: Record<Origin, Tone> = { form: "ok", document: "ok", note: "ok", ai: "warn", missing: "danger" };

/** 每個欄位是表單填寫還是 AI 建議，並附上理由；以前從文件產生的活動另有引用的原文 */
export function PlanSources({ sources }: { sources: FieldSources }) {
  return (
    <Facts wide>
      {sourceFieldIds.flatMap((field) => {
        const source = sources[field];
        if (!source) return [];
        return [(
          <Fact key={field} label={sourceFieldLabels[field]}>
            <Row>
              <Badge tone={originTone[source.origin]}>{originLabels[source.origin]}</Badge>
              {(source.quote || source.reason) && (
                <Text>{[source.quote && `「${source.quote}」`, source.reason].filter(Boolean).join(" ")}</Text>
              )}
            </Row>
          </Fact>
        )];
      })}
    </Facts>
  );
}
