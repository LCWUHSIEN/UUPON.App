import { useEffect, useState } from "react";
import { api } from "../api";
import { Alert, Button, CheckChip, Disclosure, Fieldset, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";

interface InterestsResponse {
  categories: { id: string; name: string }[];
  selected: string[];
}

/** 興趣設定，可以收合；收合時標題寫出已選的類別。活動、U 問卷與我的共用；儲存後呼叫 onSaved，讓推薦重新排序。 */
export function Interests({ onSaved }: { onSaved?: () => void }) {
  const interests = useLoad(() => api<InterestsResponse>("/member/interests"), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [open, setOpen] = useState<boolean | null>(null);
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
      setOpen(false);
    } catch (error) {
      // 沒存成功時還原成已儲存的興趣，避免畫面看起來像存好了
      setSelected(interests.data?.selected ?? []);
      setSaveError(`興趣沒有儲存成功：${error instanceof Error ? error.message : "請稍後再試"}`);
    } finally {
      setSaving(false);
    }
  };

  const saved = (interests.data?.categories ?? []).filter((c) => interests.data?.selected.includes(c.id));
  // 還沒選過興趣時展開，選過就收合；會員自己點過之後照會員的操作
  const isOpen = open ?? (interests.data !== null && saved.length === 0);
  return (
    <>
      <Disclosure isOpen={isOpen} onOpenChange={setOpen}
        summary={`感興趣的類別：${interests.data ? saved.map((c) => c.name).join("、") || "尚未選擇" : "…"}`}>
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
      </Disclosure>
      {interests.error && <Alert tone="danger">{interests.error}</Alert>}
      {saveError && <Alert tone="danger">{saveError}</Alert>}
    </>
  );
}
