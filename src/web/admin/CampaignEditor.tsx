import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { CampaignDraft, Placement } from "../../shared/campaign";
import { actionLabels, actionsRequiringReason, applyAction, canEdit, type CampaignAction } from "../../shared/lifecycle";
import { api, ApiError, type Brand, type CampaignDetail, type Store, type TemplateInfo } from "../api";
import { logActionLabel, statusLabel, statusTone } from "../labels";
import { Alert, Badge, Button, Card, Field, Input, Muted, Row, Select, Stack, Table, TextArea } from "../ui";
import { useLoad } from "../useLoad";
import { useOperator, type Role } from "./operator";

const emptyDraft: CampaignDraft = {
  name: "", brandId: null, storeIds: [], templateId: null, templateFields: {}, copy: "",
  startDate: null, endDate: null, reward: null, quota: null, budget: null, placement: null,
};

const toDraft = (c: CampaignDraft): CampaignDraft => ({
  name: c.name, brandId: c.brandId, storeIds: c.storeIds, templateId: c.templateId, templateFields: c.templateFields,
  copy: c.copy, startDate: c.startDate, endDate: c.endDate, reward: c.reward, quota: c.quota, budget: c.budget,
  placement: c.placement,
});

/** 各角色在各狀態可以做的動作 */
const roleActions: Record<Role, CampaignAction[]> = {
  staff: ["submit", "cancel", "take-down"],
  reviewer: ["approve-and-publish", "return", "cancel", "take-down"],
};

const num = (v: string) => (v === "" ? null : Number(v));

interface Refs {
  brands: Brand[];
  stores: Store[];
  templates: TemplateInfo[];
  placements: { id: Placement; name: string }[];
}

export function CampaignEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const op = useOperator();
  const refs = useLoad<Refs>(async () => {
    const [b, s, t] = await Promise.all([
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ items: Store[] }>("/admin/stores"),
      api<{ templates: TemplateInfo[]; placements: { id: Placement; name: string }[] }>("/templates"),
    ]);
    return { brands: b.items, stores: s.items, templates: t.templates, placements: t.placements };
  }, []);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [draft, setDraft] = useState<CampaignDraft>(emptyDraft);
  const [dirty, setDirty] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string; list?: string[] } | null>(null);

  useEffect(() => {
    if (!id) {
      setDetail(null);
      setDraft(emptyDraft);
      return;
    }
    api<CampaignDetail>(`/admin/campaigns/${id}`).then((d) => {
      setDetail(d);
      setDraft(toDraft(d.campaign));
      setDirty(false);
    });
  }, [id]);

  const status = detail?.campaign.status ?? "draft";
  const editable = !detail || (status === "draft" || (status === "pending" && op.role === "reviewer")) && canEdit(status);
  const update = (patch: Partial<CampaignDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError) setMessage({ tone: "danger", text: e.message, list: e.violations.map((v) => v.message) });
    else setMessage({ tone: "danger", text: String(e) });
  };

  const save = async () => {
    try {
      if (!detail) {
        const created = await api<CampaignDetail>("/admin/campaigns", { method: "POST", body: { actor: op.name, draft } });
        setMessage({ tone: "ok", text: "已建立草稿" });
        navigate(`/admin/campaigns/${created.campaign.id}`);
      } else {
        const updated = await api<CampaignDetail>(`/admin/campaigns/${detail.campaign.id}`, {
          method: "PUT",
          body: { actor: op.name, draft },
        });
        setDetail(updated);
        setDirty(false);
        setMessage({ tone: "ok", text: "已儲存" });
      }
    } catch (e) {
      fail(e);
    }
  };

  const run = async (action: CampaignAction) => {
    if (!detail) return;
    try {
      const updated = await api<CampaignDetail>(`/admin/campaigns/${detail.campaign.id}/actions`, {
        method: "POST",
        body: { actor: op.name, action, reason },
      });
      setDetail(updated);
      setDraft(toDraft(updated.campaign));
      setReason("");
      setMessage({ tone: "ok", text: `已${actionLabels[action]}` });
    } catch (e) {
      fail(e);
    }
  };

  if (!refs.data) return <Muted>載入中…</Muted>;
  const { brands, stores, templates, placements } = refs.data;
  const brandStores = stores.filter((s) => s.brandId === draft.brandId);
  const template = templates.find((t) => t.id === draft.templateId);
  const questions = Array.isArray(draft.templateFields.questions) ? (draft.templateFields.questions as string[]) : [];
  const cost = draft.reward !== null && draft.quota !== null ? draft.reward * draft.quota : null;
  const available = detail ? roleActions[op.role].filter((a) => applyAction(status, a).ok) : [];

  return (
    <Stack gap={16}>
      <Row>
        <h1>{detail ? detail.campaign.name || "（未命名）" : "新增活動"}</h1>
        {detail && (
          <Badge tone={statusTone[detail.campaign.displayStatus]}>{statusLabel(detail.campaign.displayStatus)}</Badge>
        )}
      </Row>

      {message && (
        <Alert tone={message.tone}>
          {message.text}
          {message.list && message.list.length > 0 && <ul>{message.list.map((m) => <li key={m}>{m}</li>)}</ul>}
        </Alert>
      )}
      {detail?.campaign.status === "draft" && detail.campaign.returnReason && (
        <Alert tone="warn">退回原因：{detail.campaign.returnReason}</Alert>
      )}

      <Card>
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0 }}>
          <Stack>
            <h2>活動內容</h2>
            {!editable && detail && <Muted>此狀態或角色不能修改活動內容。</Muted>}
            <Field label="活動名稱">
              <Input value={draft.name} onChange={(e) => update({ name: e.target.value })} />
            </Field>
            <Field label="品牌">
              <Select
                placeholder="請選擇"
                value={draft.brandId ?? ""}
                onChange={(e) => update({ brandId: e.target.value || null, storeIds: [] })}
                options={brands.map((b) => ({ value: b.id, label: b.name }))}
              />
            </Field>
            <fieldset style={{ border: 0, padding: 0 }}>
              <legend className="ui-muted">適用門市</legend>
              {brandStores.length === 0 && <Muted>請先選擇品牌。</Muted>}
              {brandStores.map((s) => (
                <label key={s.id} style={{ display: "block" }}>
                  <input
                    type="checkbox"
                    checked={draft.storeIds.includes(s.id)}
                    onChange={(e) =>
                      update({ storeIds: e.target.checked ? [...draft.storeIds, s.id] : draft.storeIds.filter((x) => x !== s.id) })
                    }
                  />{" "}
                  {s.name}
                </label>
              ))}
            </fieldset>
            <Field label="任務模板">
              <Select
                placeholder="請選擇"
                value={draft.templateId ?? ""}
                onChange={(e) => update({ templateId: e.target.value || null, templateFields: {} })}
                options={templates.map((t) => ({ value: t.id, label: t.name }))}
              />
            </Field>
            {template && (
              <Muted>
                {template.name}：獎勵 {template.minReward}–{template.maxReward} 點，活動最長 {template.maxDays} 天。
              </Muted>
            )}
            {draft.templateId === "survey" && (
              <Field label="問卷題目（一行一題，最多 10 題）">
                <TextArea
                  value={questions.join("\n")}
                  onChange={(e) => update({ templateFields: { questions: e.target.value.split("\n") } })}
                />
              </Field>
            )}
            {draft.templateId === "purchase" && (
              <Field label="最低消費金額（元）">
                <Input
                  type="number"
                  value={typeof draft.templateFields.minSpend === "number" ? draft.templateFields.minSpend : ""}
                  onChange={(e) => update({ templateFields: { minSpend: num(e.target.value) } })}
                />
              </Field>
            )}
            <Field label="活動文案">
              <TextArea value={draft.copy} onChange={(e) => update({ copy: e.target.value })} />
            </Field>
            <Row gap={12}>
              <Field label="開始日">
                <Input type="date" value={draft.startDate ?? ""} onChange={(e) => update({ startDate: e.target.value || null })} />
              </Field>
              <Field label="結束日">
                <Input type="date" value={draft.endDate ?? ""} onChange={(e) => update({ endDate: e.target.value || null })} />
              </Field>
              <Field label="版位">
                <Select
                  placeholder="請選擇"
                  value={draft.placement ?? ""}
                  onChange={(e) => update({ placement: (e.target.value || null) as Placement | null })}
                  options={placements.map((p) => ({ value: p.id, label: p.name }))}
                />
              </Field>
            </Row>
            <Row gap={12}>
              <Field label="獎勵點數">
                <Input type="number" value={draft.reward ?? ""} onChange={(e) => update({ reward: num(e.target.value) })} />
              </Field>
              <Field label="名額">
                <Input type="number" value={draft.quota ?? ""} onChange={(e) => update({ quota: num(e.target.value) })} />
              </Field>
              <Field label="預算（點）">
                <Input type="number" value={draft.budget ?? ""} onChange={(e) => update({ budget: num(e.target.value) })} />
              </Field>
            </Row>
            <Muted>預算估算：獎勵 × 名額 = {cost ?? "—"} / 預算 {draft.budget ?? "—"} 點</Muted>
            {editable && (
              <Row>
                <Button variant="primary" onClick={save} disabled={detail !== null && !dirty}>
                  {detail ? "儲存修改" : "建立草稿"}
                </Button>
              </Row>
            )}
          </Stack>
        </fieldset>
      </Card>

      {detail && (
        <Card>
          <Stack>
            <h2>審核規則檢查</h2>
            {detail.violations.length === 0 ? (
              <Alert tone="ok">已通過所有審核規則。</Alert>
            ) : (
              <Alert tone="warn">
                尚未通過：
                <ul>{detail.violations.map((v, i) => <li key={i}>{v.message}</li>)}</ul>
              </Alert>
            )}
            {available.length > 0 && (
              <>
                <h2>操作（{op.name}）</h2>
                {available.some((a) => actionsRequiringReason.includes(a)) && (
                  <Field label="原因（退回、取消、下架時必填）">
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                )}
                {dirty && <Muted>請先儲存修改，再進行操作。</Muted>}
                <Row>
                  {available.map((a) => (
                    <Button
                      key={a}
                      variant={a === "approve-and-publish" || a === "submit" ? "primary" : a === "return" ? "default" : "danger"}
                      disabled={dirty}
                      onClick={() => run(a)}
                    >
                      {actionLabels[a]}
                    </Button>
                  ))}
                </Row>
              </>
            )}
          </Stack>
        </Card>
      )}

      {detail && (
        <Card>
          <h2>活動紀錄</h2>
          <Table head={["時間", "操作者", "動作", "說明"]}>
            {detail.log.map((l, i) => (
              <tr key={i}>
                <td>{l.at.replace("T", " ")}</td>
                <td>{l.actor}</td>
                <td>{logActionLabel(l.action)}</td>
                <td>{l.detail}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </Stack>
  );
}

