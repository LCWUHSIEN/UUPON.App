import type { Violation } from "../../shared/campaign";
import { copyStyles, type CandidateText, type CopyStyle } from "../../shared/campaign-candidates";
import { originLabels, type FieldSources, type SourceField } from "../../shared/campaign-sources";
import type { BudgetEstimate } from "../../shared/campaign-draft";
import type { Placement } from "../../shared/campaign";
import type { Giveaway } from "../../shared/giveaway";
import { giveawayFacts } from "../giveawayFacts";
import { placementName } from "../labels";
import { Alert, Badge, Button, Card, Checkbox, Fact, Facts, Grid, Heading, Row, Stack, Text } from "../ui";

/** 產生後暫存在畫面的方案；選中的才建立活動 */
export interface Candidate extends CandidateText {
  copyStyle: CopyStyle;
  storeIds: string[];
  storeNames: string[];
  reward: number;
  quota: number;
  placement: Placement | null;
  requirement: string;
  violations: Violation[];
  estimate: BudgetEstimate;
  sources: FieldSources;
}

/** 並排比較方案。replacing 是正在換版本的位置 */
export function CandidateList({ candidates, giveaway, selected, replacing, disabled, onSelect, onReplace }: {
  candidates: Candidate[];
  giveaway: Giveaway | null;
  selected: boolean[];
  replacing: number | null;
  disabled: boolean;
  onSelect: (index: number, selected: boolean) => void;
  onReplace: (index: number) => void;
}) {
  return (
    <Grid minWidth={280} max={3}>
      {candidates.map((c, i) => {
        const value = (field: SourceField, text: string) => (
          <Row>
            <Text>{text}</Text>
            {c.sources[field]?.origin === "ai" && <Badge tone="warn">{originLabels.ai}</Badge>}
          </Row>
        );
        return (
          <Card key={i} testId={`candidate-${i + 1}`}>
            <Stack>
              <Row><Badge tone="info">{`方案 ${i + 1}`}</Badge><Badge>{c.angle}</Badge></Row>
              <Heading level={2}>{c.name}</Heading>
              <Text>{c.copy}</Text>
              <Facts>
                <Fact label="獎勵">{value("reward", `${c.reward} 點`)}</Fact>
                <Fact label="名額">{value("quota", `${c.quota} 個`)}</Fact>
                <Fact label="最多發出">{`${c.estimate.maxPoints.toLocaleString("en-US")} 點`}</Fact>
                <Fact label="任務內容">{value("templateFields", c.requirement)}</Fact>
                <Fact label="適用門市">{value("storeIds", c.storeNames.join("、"))}</Fact>
                <Fact label="文案風格">{value("copyStyle", copyStyles[c.copyStyle])}</Fact>
                {c.placement && <Fact label="版位">{value("placement", placementName(c.placement))}</Fact>}
                {giveawayFacts(giveaway) ?? <Fact label="贈品">沒有贈品</Fact>}
              </Facts>
              {c.violations.length > 0 && <Alert tone="warn" items={c.violations.map((v) => v.message)}>建立後要修正才能核准：</Alert>}
              <Checkbox label={`選擇方案 ${i + 1}`} checked={selected[i] ?? false} onChange={(checked) => onSelect(i, checked)} />
              <Row>
                <Button disabled={disabled} name={`換一個版本：方案 ${i + 1}`} onClick={() => onReplace(i)}>
                  {replacing === i ? "產生中…" : "換一個版本"}
                </Button>
              </Row>
            </Stack>
          </Card>
        );
      })}
    </Grid>
  );
}
