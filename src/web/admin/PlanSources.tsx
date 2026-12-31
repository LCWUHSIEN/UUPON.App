import { originLabels, sourceFieldIds, sourceFieldLabels, type FieldSources, type Origin } from "../../shared/campaign-plan";
import { Badge, Fact, Facts, Row, Text, type Tone } from "../ui";

const originTone: Record<Origin, Tone> = { form: "ok", document: "ok", note: "ok", ai: "warn", missing: "danger" };

/** 每個欄位是表單填寫、文件寫明、補充說明、AI 建議，還是沒有提到，並附上原文或理由 */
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
