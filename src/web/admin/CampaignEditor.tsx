import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { CampaignDraft, Placement } from "../../shared/campaign";
import {
  actionLabels,
  actionsRequiringReason,
  availableActions,
  canEditAs,
  hasBeenPublished,
  type CampaignAction,
} from "../../shared/lifecycle";
import { getTaskTemplate, type TemplateField } from "../../shared/templates";
import { api, ApiError, type Brand, type CampaignDetail, type Store, type TemplateInfo } from "../api";
import { logActionLabel, statusLabel, statusTone } from "../labels";
import {
  Alert,
  Badge,
  Button,
  type ButtonVariant,
  Card,
  Checkbox,
  Field,
  Fieldset,
  Heading,
  Input,
  Muted,
  Row,
  Select,
  Stack,
  Table,
  TableCell,
  TableRow,
  TextArea,
} from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { SurveySummary } from "./SurveySummary";
import { TaskRecords } from "./TaskRecords";

const emptyDraft: CampaignDraft = {
  name: "", brandId: null, storeIds: [], templateId: null, templateFields: {}, copy: "",
  startDate: null, endDate: null, reward: null, quota: null, budget: null, placement: null,
};

/** 從活動取出草稿欄位（去掉狀態、時間等） */
const toDraft = (c: CampaignDraft): CampaignDraft =>
  Object.fromEntries(Object.keys(emptyDraft).map((k) => [k, c[k as keyof CampaignDraft]])) as unknown as CampaignDraft;

const actionVariant: Record<CampaignAction, ButtonVariant> = {
  submit: "primary",
  "approve-and-publish": "primary",
  return: "default",
  cancel: "danger",
  "take-down": "danger",
};

const num = (v: string) => (v === "" ? null : Number(v));

interface Refs {
  brands: Brand[];
  stores: Store[];
  templates: TemplateInfo[];
  placements: { id: Placement; name: string }[];
}

function TemplateFieldInput({ field, fields, onChange }: {
  field: TemplateField;
  fields: Record<string, unknown>;
  onChange: (fields: Record<string, unknown>) => void;
}) {
  const value = fields[field.key];
  if (field.kind === "lines") {
    return (
      <Field label={field.label}>
        <TextArea
          value={Array.isArray(value) ? value.join("\n") : ""}
          onChange={(e) => onChange({ ...fields, [field.key]: e.target.value.split("\n") })}
        />
      </Field>
    );
  }
  return (
    <Field label={field.label}>
      <Input
        type="number"
        value={typeof value === "number" ? value : ""}
        onChange={(e) => onChange({ ...fields, [field.key]: num(e.target.value) })}
      />
    </Field>
  );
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
  /** 按下退回、取消或下架後，等待填寫原因的動作 */
  const [pendingReasonAction, setPendingReasonAction] = useState<CampaignAction | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string; items?: string[] } | null>(null);

  useEffect(() => {
    setPendingReasonAction(null);
    setReason("");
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
  const editable = canEditAs(status, op.role);
  const update = (patch: Partial<CampaignDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError) setMessage({ tone: "danger", text: e.message, items: e.violations.map((v) => v.message) });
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
      setPendingReasonAction(null);
      setMessage({ tone: "ok", text: `已${actionLabels[action]}` });
    } catch (e) {
      fail(e);
    }
  };

  if (!refs.data) return <Muted>載入中…</Muted>;
  const { brands, stores, templates, placements } = refs.data;
  const brandStores = stores.filter((s) => s.brandId === draft.brandId);
  const template = templates.find((t) => t.id === draft.templateId);
  const cost = draft.reward !== null && draft.quota !== null ? draft.reward * draft.quota : null;
  const actions = detail ? availableActions(status, op.role) : [];
  // 切換角色後若已不能做這個動作，就收起原因欄位
  const reasonAction = pendingReasonAction && actions.includes(pendingReasonAction) ? pendingReasonAction : null;
  const savedTemplate = detail ? getTaskTemplate(detail.campaign.templateId) : undefined;
  const showParticipation = detail !== null && hasBeenPublished(detail.campaign.status);

  return (
    <Stack gap={16}>
      <Row>
        <Heading level={1}>{detail ? detail.campaign.name || "（未命名）" : "新增活動"}</Heading>
        {detail && (
          <Badge tone={statusTone[detail.campaign.displayStatus]}>{statusLabel(detail.campaign.displayStatus)}</Badge>
        )}
      </Row>

      {message && <Alert tone={message.tone} items={message.items}>{message.text}</Alert>}
      {detail?.campaign.status === "draft" && detail.campaign.returnReason && (
        <Alert tone="warn">退回原因：{detail.campaign.returnReason}</Alert>
      )}

      <Card>
        <Fieldset disabled={!editable}>
          <Stack>
            <Heading level={2}>活動內容</Heading>
            {!editable && <Muted>此狀態或角色不能修改活動內容。</Muted>}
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
            <Fieldset legend="適用門市">
              {brandStores.length === 0 && <Muted>請先選擇品牌。</Muted>}
              {brandStores.map((s) => (
                <Checkbox
                  key={s.id}
                  label={s.name}
                  checked={draft.storeIds.includes(s.id)}
                  onChange={(checked) =>
                    update({ storeIds: checked ? [...draft.storeIds, s.id] : draft.storeIds.filter((x) => x !== s.id) })
                  }
                />
              ))}
            </Fieldset>
            <Field label="任務模板">
              <Select
                placeholder="請選擇"
                value={draft.templateId ?? ""}
                onChange={(e) => update({ templateId: e.target.value || null, templateFields: {} })}
                options={templates.map((t) => ({ value: t.id, label: t.name }))}
              />
            </Field>
            {template && (
              <>
                <Muted>
                  {template.name}：獎勵 {template.minReward}–{template.maxReward} 點，活動最長 {template.maxDays} 天。
                </Muted>
                {template.fields.map((f) => (
                  <TemplateFieldInput
                    key={f.key}
                    field={f}
                    fields={draft.templateFields}
                    onChange={(templateFields) => update({ templateFields })}
                  />
                ))}
              </>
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
        </Fieldset>
      </Card>

      {detail && (
        <Card>
          <Stack>
            <Heading level={2}>審核規則檢查</Heading>
            {detail.violations.length === 0 ? (
              <Alert tone="ok">已通過所有審核規則。</Alert>
            ) : (
              <Alert tone="warn" items={detail.violations.map((v) => v.message)}>尚未通過：</Alert>
            )}
            {actions.length > 0 && (
              <>
                <Heading level={2}>操作（{op.name}）</Heading>
                {dirty && <Muted>請先儲存修改，再進行操作。</Muted>}
                {reasonAction ? (
                  <Stack>
                    <Field label={`${actionLabels[reasonAction]}原因`}>
                      <Input value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <Row>
                      <Button variant={actionVariant[reasonAction]} disabled={dirty || reason.trim() === ""}
                        onClick={() => run(reasonAction)}>
                        確認{actionLabels[reasonAction]}
                      </Button>
                      <Button onClick={() => { setPendingReasonAction(null); setReason(""); }}>返回</Button>
                    </Row>
                  </Stack>
                ) : (
                  <Row>
                    {actions.map((a) => (
                      <Button key={a} variant={actionVariant[a]} disabled={dirty}
                        onClick={() => (actionsRequiringReason.includes(a) ? setPendingReasonAction(a) : run(a))}>
                        {actionLabels[a]}
                      </Button>
                    ))}
                  </Row>
                )}
              </>
            )}
          </Stack>
        </Card>
      )}

      {detail && (
        <Card>
          <Heading level={2}>活動紀錄</Heading>
          <Muted>紀錄的是操作當下的實際時間，不是展示時間。</Muted>
          <Table head={["時間（實際時間）", "操作者", "動作", "說明"]}>
            {detail.log.map((l, i) => (
              <TableRow key={i}>
                <TableCell>{l.at.replace("T", " ")}</TableCell>
                <TableCell>{l.actor}</TableCell>
                <TableCell>{logActionLabel(l.action)}</TableCell>
                <TableCell>{l.detail}</TableCell>
              </TableRow>
            ))}
          </Table>
        </Card>
      )}
      {/* 問卷摘要、驗證與發點紀錄要等會員參與後才有內容，草稿和待審核時不顯示 */}
      {showParticipation && savedTemplate?.survey && (
        <SurveySummary key={`survey-${detail.campaign.id}`} campaignId={detail.campaign.id} />
      )}
      {showParticipation && <TaskRecords key={detail.campaign.id} campaignId={detail.campaign.id}
        isPurchase={Boolean(savedTemplate?.purchase)} />}
    </Stack>
  );
}
