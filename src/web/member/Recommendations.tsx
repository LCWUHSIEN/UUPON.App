import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { RecommendedTask } from "../../shared/recommendation";
import { taskDecisionLabels } from "../../shared/task-verification";
import { api } from "../api";
import { Alert, Badge, Button, Card, Checkbox, Fieldset, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

interface InterestsResponse {
  categories: { id: string; name: string }[];
  selected: string[];
}

interface RecommendationsResponse {
  ai: { provider: string; simulated: boolean };
  interests: { id: string; name: string }[];
  tasks: RecommendedTask[];
}

function RecommendedCard({ task }: { task: RecommendedTask }) {
  return (
    <Card testId={`recommendation-${task.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone="primary">{task.brand.category}</Badge>
          {task.matched && <Badge tone="ok">符合你的興趣</Badge>}
          <Muted>{task.brand.name}</Muted>
        </Row>
        <h3>{task.name}</h3>
        <Muted>資格：{taskDecisionLabels[task.eligibility]}</Muted>
        <Muted>條件：{task.requirement}</Muted>
        <Row>
          <Badge tone="ok">+{task.reward} 點</Badge>
          <Link to={`/tasks/${encodeURIComponent(task.id)}`}>查看任務</Link>
        </Row>
      </Stack>
    </Card>
  );
}

/** 任務推薦：會員選擇興趣，看到依興趣排序、且可以參與的任務。推薦失敗時提示改看一般任務清單。 */
export function Recommendations() {
  const interests = useLoad(() => api<InterestsResponse>("/member/interests"), []);
  const recommendations = useLoad(() => api<RecommendationsResponse>("/member/recommendations"), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (interests.data) setSelected(interests.data.selected);
  }, [interests.data]);

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => (checked ? [...current, id] : current.filter((x) => x !== id)));
  const save = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await api("/member/interests", { method: "PUT", body: { categoryIds: selected } });
      interests.reload();
      recommendations.reload();
    } catch (error) {
      // 沒存成功時還原成已儲存的興趣，避免畫面看起來像存好了
      setSelected(interests.data?.selected ?? []);
      setSaveError(`興趣沒有儲存成功：${error instanceof Error ? error.message : "請稍後再試"}`);
    } finally {
      setSaving(false);
    }
  };

  const data = recommendations.data;
  return (
    <section aria-labelledby="recommend-title">
      <Stack>
        <h2 id="recommend-title">為你推薦</h2>
        {data?.ai.simulated && <Alert tone="warn">目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效。</Alert>}
        <Card>
          <Fieldset legend="選擇你有興趣的類別" disabled={saving}>
            <Row gap={12}>
              {(interests.data?.categories ?? []).map((c) => (
                <Checkbox key={c.id} label={c.name} checked={selected.includes(c.id)} onChange={(checked) => toggle(c.id, checked)} />
              ))}
            </Row>
            <Row>
              <Button variant="primary" onClick={save}>{saving ? "儲存中…" : "儲存興趣"}</Button>
            </Row>
          </Fieldset>
        </Card>
        {saveError && <Alert tone="danger">{saveError}</Alert>}
        {recommendations.error && <Alert tone="warn">{recommendations.error}</Alert>}
        {data && data.interests.length === 0 && <Muted>選擇興趣後，符合興趣的任務會排在前面。</Muted>}
        {data && data.tasks.length === 0 && <Muted>目前沒有可以參與的任務。</Muted>}
        {data?.tasks.map((t) => <RecommendedCard key={t.id} task={t} />)}
      </Stack>
    </section>
  );
}
