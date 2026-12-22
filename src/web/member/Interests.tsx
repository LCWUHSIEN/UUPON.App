import { useEffect, useState } from "react";
import { api } from "../api";
import { Alert, Button, Card, CheckChip, Fieldset, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

interface InterestsResponse {
  categories: { id: string; name: string }[];
  selected: string[];
}

/** 興趣設定。活動、U 問卷與我的共用；儲存後呼叫 onSaved，讓推薦重新排序。 */
export function Interests({ onSaved }: { onSaved?: () => void }) {
  const interests = useLoad(() => api<InterestsResponse>("/member/interests"), []);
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
      onSaved?.();
    } catch (error) {
      // 沒存成功時還原成已儲存的興趣，避免畫面看起來像存好了
      setSelected(interests.data?.selected ?? []);
      setSaveError(`興趣沒有儲存成功：${error instanceof Error ? error.message : "請稍後再試"}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card>
        <Fieldset legend="選擇你有興趣的類別" disabled={saving}>
          <Stack>
            <Row>
              {(interests.data?.categories ?? []).map((c) => (
                <CheckChip key={c.id} label={c.name} checked={selected.includes(c.id)} onChange={(checked) => toggle(c.id, checked)} />
              ))}
            </Row>
            <Row>
              <Button variant="primary" onClick={save}>{saving ? "儲存中…" : "儲存興趣"}</Button>
            </Row>
          </Stack>
        </Fieldset>
      </Card>
      {saveError && <Alert tone="danger">{saveError}</Alert>}
    </>
  );
}
