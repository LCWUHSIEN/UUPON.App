import { AUTO_IMAGE, GeneratedImages, type ImageBatch } from "./GeneratedImages";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { COPY_MAX, copyLength, reviewCopy, type CampaignDraft, type Placement } from "../../shared/campaign";
import { copyDraft, emptyDraft, toDraft, withAutoBudget } from "../../shared/campaign-draft";
import { giveawayText } from "../../shared/giveaway";
import {
  actionLabels,
  actionsRequiringReason,
  canEdit,
  hasBeenPublished,
  takeDownEffects,
  type CampaignAction,
} from "../../shared/lifecycle";
import { weekdayDisplayOrder, weekdayLabels, weekdaysText } from "../../shared/hours";
import {
  approvalUrgencyLabels, effectivePublishDate, isStartPassed, lateStartOptions, periodDays, publishPlan, rescheduleLateStart, type LateStart,
} from "../../shared/schedule";
import { availableActions, can, roles, signature, type Role } from "../../shared/roles";
import {
  choiceQuestions, defaultSurveyOptions, getTaskTemplate, MAX_SURVEY_OPTIONS, MIN_SURVEY_OPTIONS, type ChoiceQuestion, type TemplateField,
} from "../../shared/templates";
import type { CampaignParticipation } from "../../shared/task-verification";
import { api, ApiError, type Brand, type CampaignDetail, type Store, type TemplateInfo } from "../api";
import { logActionLabel, placementName, statusLabel, statusTone, taskTemplateName } from "../labels";
import {
  Alert,
  campaignImage,
  Badge,
  BulletList,
  Button,
  ButtonLink,
  type ButtonVariant,
  Card,
  CheckChip,
  Checkbox,
  Fact,
  Facts,
  Field,
  FieldRow,
  Fieldset,
  Heading,
  Input,
  Muted,
  Row,
  SaveBar,
  Select,
  SideLayout,
  Stack,
  Table,
  TableCell,
  TableRow,
  Text,
  TextArea,
} from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { BackToList } from "./BackToList";
import { campaignSlots, encodePhoto, ImageFields, type ImageChanges } from "./ImageFields";
import { MemberPreview } from "./MemberPreview";
import { GiveawayFields } from "./GiveawayFields";
import { PlanSources } from "./PlanSources";
import { CampaignPeriod } from "./CampaignPeriod";
import { SurveySummary } from "./SurveySummary";
import { ParticipationStats, VerificationRecords } from "./Participation";

const actionVariant: Record<CampaignAction, ButtonVariant> = {
  submit: "primary",
  "approve-and-publish": "primary",
  return: "default",
  cancel: "danger",
  unschedule: "default",
  "take-down": "danger",
};

const num = (v: string) => (v === "" ? null : Number(v));

interface Refs {
  brands: Brand[];
  stores: Store[];
  templates: TemplateInfo[];
  placements: { id: Placement; name: string }[];
  today: string;
}

/** 選擇題：一題一組題目與選項。新的一題先帶入預設選項，題目問頻率或看法時改成適合的選項。 */
function ChoicesInput({ label, value, onChange }: { label: string; value: unknown; onChange: (questions: ChoiceQuestion[]) => void }) {
  const blank = { text: "", options: [...defaultSurveyOptions] };
  const questions = (Array.isArray(value) ? value as ChoiceQuestion[] : [blank])
    .map((q) => typeof q === "string" ? { text: q, options: [...defaultSurveyOptions] } : q);
  const update = (index: number, change: Partial<typeof blank>) => onChange(questions.map((q, i) => i === index ? { ...q, ...change } : q));
  return (
    <Fieldset legend={label}>
      <Stack>
        {questions.map((q, i) => (
          <Stack key={i} gap={8}>
            <Field label={`選擇題 ${i + 1} 的題目`}>
              <Input value={q.text} onChange={(e) => update(i, { text: e.target.value })} />
            </Field>
            <Field label={`選擇題 ${i + 1} 的選項（一行一個，${MIN_SURVEY_OPTIONS} 到 ${MAX_SURVEY_OPTIONS} 個）`}>
              <TextArea rows={4} value={q.options.join("\n")} onChange={(e) => update(i, { options: e.target.value.split("\n") })} />
            </Field>
            <Row><Button name={`移除選擇題 ${i + 1}`} onClick={() => onChange(questions.filter((_, x) => x !== i))}>移除這一題</Button></Row>
          </Stack>
        ))}
        <Row><Button onClick={() => onChange([...questions, blank])}>新增選擇題</Button></Row>
      </Stack>
    </Fieldset>
  );
}

function TemplateFieldInput({ field, fields, onChange }: {
  field: TemplateField;
  fields: Record<string, unknown>;
  onChange: (fields: Record<string, unknown>) => void;
}) {
  const value = fields[field.key];
  if (field.kind === "choices") {
    return <ChoicesInput label={field.label} value={value} onChange={(questions) => onChange({ ...fields, [field.key]: questions })} />;
  }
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
  if (field.kind === "weekdays") {
    const days = Array.isArray(value) ? (value as number[]) : [];
    return (
      <Fieldset legend={field.label} required>
        <Row>
          {weekdayDisplayOrder.map((d) => (
            <CheckChip key={d} label={`週${weekdayLabels[d]}`} checked={days.includes(d)}
              onChange={(checked) => onChange({ ...fields, [field.key]: checked ? [...days, d] : days.filter((x) => x !== d) })} />
          ))}
        </Row>
      </Fieldset>
    );
  }
  if (field.kind === "time") {
    return (
      <Field label={field.label} required>
        <Input type="time" value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange({ ...fields, [field.key]: e.target.value })} />
      </Field>
    );
  }
  return (
    <Field label={field.label} required>
      <Input
        type="number"
        value={typeof value === "number" ? value : ""}
        onChange={(e) => onChange({ ...fields, [field.key]: num(e.target.value) })}
      />
    </Field>
  );
}

/** 側欄的一句話：現在該做什麼。可做的動作只看 availableActions。 */
function nextStep({ campaign, violations, log, today }: CampaignDetail, actions: CampaignAction[], role: Role): string {
  const passed = violations.length === 0;
  const plan = isStartPassed(campaign, today) ? "開始日已過，核准時要選擇今天開始或整段順延。" : `核准後${publishPlan(campaign, today)}。`;
  if (campaign.status === "draft" && actions.includes("submit")) {
    return passed ? "已通過所有檢查，可以送審，由審核者或管理者核准並發布。" : "請先修正未通過的規則，再送審。";
  }
  if (campaign.status === "draft" && actions.length === 0) {
    return can(role, "campaign-review") ? "編輯送審後，才能審核這個活動。" : "活動還在編輯，會員看不到。";
  }
  if (campaign.status === "pending" && !actions.includes("approve-and-publish")) {
    return "等待審核者或管理者核准並發布，或退回修改。";
  }
  if (campaign.status === "pending") {
    if (!passed && !can(role, "campaign-edit")) return "還有規則未通過，請退回給編輯修改。";
    const source = log.some((l) => l.action === "ai-draft") ? "這是 AI 產生的活動，" : "";
    return source + (passed ? `請審核內容，再核准並發布或退回。${plan}` : "還有規則未通過。請修改內容，或退回成草稿。");
  }
  if (actions.includes("approve-and-publish")) {
    return passed ? `已通過所有檢查，可以核准並發布。${plan}` : "請先修正未通過的規則，規則全部通過才能核准並發布。";
  }
  switch (campaign.displayStatus) {
    case "published": return "會員看得到這個活動。";
    case "published-not-started": return `會員看得到預告，${campaign.startDate} 起可以參加。`;
    case "scheduled": return `會員從 ${effectivePublishDate(campaign)} 起看得到這個活動${campaign.publishDate ? `，${campaign.startDate} 起可以參加` : ""}。${
      actions.includes("unschedule") ? "要改期可以取消排程，回到草稿修改。" : ""}`;
    default: return `活動${statusLabel(campaign.displayStatus)}，會員看不到。`;
  }
}

const lateStartLabels: Record<LateStart, string> = { "start-today": "今天開始", shift: "整段順延" };

const none = "未填寫";
const templateValue = (kind: TemplateField["kind"], value: unknown): ReactNode => {
  if (kind === "weekdays") return Array.isArray(value) && value.length > 0 ? weekdaysText(value as number[]) : none;
  if (kind === "time") return typeof value === "string" && value ? value : none;
  if (kind === "choices") {
    const questions = choiceQuestions(value).map((q) => `${q.text}（選項：${q.options.join("／")}）`);
    return questions.length > 0 ? <BulletList items={questions} /> : none;
  }
  if (!Array.isArray(value)) return typeof value === "number" ? value : none;
  const lines = value.map(String).filter((line) => line.trim() !== "");
  return lines.length > 0 ? <BulletList items={lines} /> : none;
};

/** 不能修改時的活動內容 */
function CampaignFacts({ draft, refs, image }: { draft: CampaignDraft; refs: Refs; image?: string }) {
  const template = refs.templates.find((t) => t.id === draft.templateId);
  const storeNames = refs.stores.filter((s) => draft.storeIds.includes(s.id)).map((s) => s.name);
  return (
    <>
      <Card>
        <Heading level={2}>基本資料</Heading>
        <Facts wide>
          <Fact label="活動名稱">{draft.name || none}</Fact>
          <Fact label="品牌">{refs.brands.find((b) => b.id === draft.brandId)?.name ?? none}</Fact>
          <Fact label="適用門市">{storeNames.join("、") || none}</Fact>
          <Fact label="活動文案">{draft.copy || none}</Fact>
        </Facts>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>任務內容</Heading>
          <Facts wide>
            <Fact label="任務模板">{taskTemplateName(draft.templateId)}</Fact>
            {/* 清單欄位的標籤後半是填寫說明，只看內容時不需要 */}
            {template?.fields.map((f) => (
              <Fact key={f.key} label={f.kind === "lines" || f.kind === "choices" ? f.label.split("（")[0] : f.label}>
                {templateValue(f.kind, draft.templateFields[f.key])}
              </Fact>
            ))}
          </Facts>
          <MemberPreview draft={draft} image={image} />
        </Stack>
      </Card>
      <Card>
        <Heading level={2}>期間與版位</Heading>
        <Facts wide>
          <Fact label="發布日">{draft.publishDate ?? (draft.startDate ? `${draft.startDate}（與開始日相同）` : none)}</Fact>
          <Fact label="開始日">{draft.startDate ?? none}</Fact>
          <Fact label="結束日">{draft.endDate ?? none}</Fact>
          <Fact label="版位">{placementName(draft.placement)}</Fact>
        </Facts>
      </Card>
      <Card>
        <Heading level={2}>獎勵與預算</Heading>
        <Facts wide>
          <Fact label="獎勵點數">{draft.reward ?? none}</Fact>
          <Fact label="名額">{draft.quota ?? none}</Fact>
          <Fact label="預算（點）">{draft.budget ?? none}</Fact>
        </Facts>
        <BudgetEstimate draft={draft} />
      </Card>
      <Card>
        <Heading level={2}>贈品</Heading>
        {draft.giveaway ? (
          <Facts wide>
            <Fact label="贈品">{giveawayText(draft.giveaway) || none}</Fact>
            <Fact label="領取方式">{draft.giveaway.pickup || none}</Fact>
          </Facts>
        ) : <Muted>沒有贈品。</Muted>}
      </Card>
    </>
  );
}

function BudgetEstimate({ draft: { reward, quota, budget } }: { draft: CampaignDraft }) {
  const cost = reward !== null && quota !== null ? reward * quota : null;
  return <Muted>預算估算：獎勵 × 名額 = {cost ?? "—"} / 預算 {budget ?? "—"} 點</Muted>;
}

interface Message { tone: "ok" | "danger"; text: string; items?: string[] }
const MessageAlert = ({ message }: { message: Message }) =>
  <Alert tone={message.tone} items={message.items}>{message.text}</Alert>;

export function CampaignEditor() {
  const { id } = useParams();
  /** 複製為新活動：從哪一個活動帶入內容 */
  const [search] = useSearchParams();
  const copyFrom = search.get("from");
  const navigate = useNavigate();
  const op = useOperator();
  const refs = useLoad<Refs>(async () => {
    const [b, s, t, settings] = await Promise.all([
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ items: Store[] }>("/admin/stores"),
      api<{ templates: TemplateInfo[]; placements: { id: Placement; name: string }[] }>("/templates"),
      api<{ displayTime: string }>("/settings"),
    ]);
    return { brands: b.items, stores: s.items, templates: t.templates, placements: t.placements, today: settings.displayTime.slice(0, 10) };
  }, []);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [draft, setDraft] = useState<CampaignDraft>(emptyDraft);
  const [images, setImages] = useState<ImageChanges>({});
  useEffect(() => {
    const url = images.photo?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [images.photo]);
  const [copied, setCopied] = useState<{ from: string; name: string; photoUrl: string | null } | null>(null);
  const [batch, setBatch] = useState<ImageBatch | null>(null);
  const [dirty, setDirty] = useState(false);
  const [reason, setReason] = useState("");
  /** 按下退回、取消或下架後，等待填寫原因的動作 */
  const [pendingReasonAction, setPendingReasonAction] = useState<CampaignAction | null>(null);
  /** 開始日已過，核准前要先選擇怎麼調整期間 */
  const [choosingStart, setChoosingStart] = useState(false);
  /** 結果顯示在按下的按鈕旁邊：操作的在側欄，儲存的在儲存列 */
  const [actionMessage, setActionMessage] = useState<Message | null>(null);
  const [saveMessage, setSaveMessage] = useState<Message | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setPendingReasonAction(null);
    setChoosingStart(false);
    setReason("");
    setActionMessage(null);
    setLoadError(null);
    setCopied(null);
    setImages({});
    setBatch(null);
    if (!id) {
      setDetail(null);
      setDraft(emptyDraft);
      setDirty(false);
      if (copyFrom) {
        api<CampaignDetail>(`/admin/campaigns/${encodeURIComponent(copyFrom)}`).then(({ campaign }) => {
          setDraft(copyDraft(campaign));
          setCopied({ from: copyFrom, name: campaign.name, photoUrl: campaign.photoUrl });
        }, (e: Error) => setLoadError(e.message));
      }
      return;
    }
    api<CampaignDetail>(`/admin/campaigns/${id}`).then((d) => {
      setDetail(d);
      setDraft(toDraft(d.campaign));
      setDirty(false);
    }, (e: Error) => setLoadError(e.message));
  }, [id, copyFrom]);

  const showParticipation = detail !== null && hasBeenPublished(detail.campaign.status);
  const participation = useLoad(async () => showParticipation && id
    ? api<CampaignParticipation>(`/admin/campaigns/${encodeURIComponent(id)}/participation`) : null, [showParticipation, id]);

  const status = detail?.campaign.status ?? "draft";
  const mayEdit = can(op.role, "campaign-edit");
  const editable = canEdit(status) && mayEdit;
  // 切換到不能修改的角色時，還沒儲存的修改不影響審核（審核的是已儲存的內容）
  const unsaved = dirty && editable;
  const update = (patch: Partial<CampaignDraft>) => {
    setDraft((d) => withAutoBudget(d, patch));
    setDirty(true);
    setSaveMessage(null);
  };

  const failure = (e: unknown): Message => e instanceof ApiError
    ? { tone: "danger", text: e.message, items: e.violations.map((v) => v.message) }
    : { tone: "danger", text: String(e) };

  const save = async () => {
    setActionMessage(null);
    try {
      const photo = images.photo ? await encodePhoto(images.photo.blob) : images.photo;
      if (!detail) {
        const created = await api<CampaignDetail>("/admin/campaigns", {
          method: "POST",
          body: { draft, photo, copyFrom: copied?.from, images: batch ? { batchId: batch.id, imageId: batch.selected?.id ?? null } : undefined },
        });
        setSaveMessage({ tone: "ok", text: "已建立草稿" });
        navigate(`/admin/campaigns/${created.campaign.id}`);
      } else {
        const saved = await api<CampaignDetail>(`/admin/campaigns/${detail.campaign.id}`, {
          method: "PUT",
          body: { draft, photo },
        });
        setDetail(saved);
        setDraft(toDraft(saved.campaign));
        setImages({});
        setDirty(false);
        setSaveMessage({ tone: "ok", text: "已儲存" });
      }
    } catch (e) {
      setSaveMessage(failure(e));
    }
  };

  const run = async (action: CampaignAction, lateStart?: LateStart) => {
    if (!detail) return;
    setSaveMessage(null);
    try {
      const updated = await api<CampaignDetail>(`/admin/campaigns/${detail.campaign.id}/actions`, {
        method: "POST",
        body: { action, reason, lateStart },
      });
      setDetail(updated);
      setDraft(toDraft(updated.campaign));
      setDirty(false);
      setReason("");
      setPendingReasonAction(null);
      setChoosingStart(false);
      setActionMessage({ tone: "ok", text: `已${actionLabels[action]}` });
    } catch (e) {
      setActionMessage(failure(e));
    }
  };

  const error = loadError ?? refs.error;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!refs.data || (id ? detail?.campaign.id !== id : detail !== null || (copyFrom ?? undefined) !== copied?.from)) return <Muted>載入中…</Muted>;
  const { brands, stores, templates, placements } = refs.data;
  const savedPhoto = batch?.selected?.url ?? detail?.campaign.photoUrl ?? copied?.photoUrl ?? null;
  const currentPhoto = images.photo === undefined ? savedPhoto : images.photo?.url ?? null;
  const brand = brands.find(b => b.id === draft.brandId);
  const image = campaignImage(id ?? "", currentPhoto, brand?.photoUrl ?? null, brand?.categoryId);
  const brandStores = stores.filter((s) => s.brandId === draft.brandId);
  const template = templates.find((t) => t.id === draft.templateId);
  const actions = detail ? availableActions(status, op.role, detail.campaign.displayStatus) : [];
  const late = detail !== null && isStartPassed(detail.campaign, detail.today);
  const latePlans = detail && late && choosingStart && actions.includes("approve-and-publish")
    ? lateStartOptions.map((option) => ({ option, ...rescheduleLateStart(toDraft(detail.campaign), detail.today, option) })) : null;
  // 狀態改變後若已不能做這個動作，就收起原因欄位
  const reasonAction = pendingReasonAction && actions.includes(pendingReasonAction) ? pendingReasonAction : null;
  const savedTemplate = detail ? getTaskTemplate(detail.campaign.templateId) : undefined;
  // 已發布的活動不能修改，要再辦就帶入內容另外建立
  const copyable = detail !== null && !canEdit(status) && mayEdit;

  const side = detail && (
    <Card>
      <Stack>
        <Row>
          <Text strong>狀態</Text>
          <Badge tone={statusTone[detail.campaign.displayStatus]}>{statusLabel(detail.campaign.displayStatus)}</Badge>
          {detail.campaign.approvalUrgency && (
            <Badge tone={detail.campaign.approvalUrgency === "overdue" ? "danger" : "warn"}>{approvalUrgencyLabels[detail.campaign.approvalUrgency]}</Badge>
          )}
        </Row>
        <Text>{nextStep(detail, actions, op.role)}</Text>
        {actionMessage && <MessageAlert message={actionMessage} />}
        {detail.campaign.status === "draft" && detail.campaign.returnReason && (
          <Alert tone="warn">退回原因：{detail.campaign.returnReason}</Alert>
        )}
        <Heading level={2}>審核規則檢查</Heading>
        {detail.violations.length === 0 ? (
          <Alert tone="ok">已通過所有審核規則。</Alert>
        ) : (
          <Alert tone="warn" items={detail.violations.map((v) => v.message)}>尚未通過：</Alert>
        )}
        {(actions.length > 0 || copyable) && (
          <>
            <Heading level={2}>操作：{signature(op)}</Heading>
            {latePlans && (
              <Stack>
                <Text>開始日 {detail?.campaign.startDate} 已過，請選擇：</Text>
                {latePlans.map(({ option, startDate, endDate }) => (
                  <Text key={option}>
                    {lateStartLabels[option]}：{startDate} – {endDate}{startDate && endDate && startDate <= endDate && `（${periodDays(startDate, endDate)} 天）`}
                  </Text>
                ))}
                <Row>
                  {latePlans.map(({ option }) => (
                    <Button key={option} variant="primary" disabled={unsaved} onClick={() => run("approve-and-publish", option)}>{lateStartLabels[option]}</Button>
                  ))}
                  <Button onClick={() => setChoosingStart(false)}>返回</Button>
                </Row>
              </Stack>
            )}
            {unsaved && <Muted>請先儲存修改，再進行操作。</Muted>}
            {reasonAction ? (
              <Stack>
                {reasonAction === "take-down" && <Alert tone="warn" items={takeDownEffects}>下架後：</Alert>}
                <Field label={`${actionLabels[reasonAction]}原因`}>
                  <Input value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
                </Field>
                <Row>
                  <Button variant={actionVariant[reasonAction]} disabled={unsaved || reason.trim() === ""}
                    onClick={() => run(reasonAction)}>
                    確認{actionLabels[reasonAction]}
                  </Button>
                  <Button onClick={() => { setPendingReasonAction(null); setReason(""); }}>返回</Button>
                </Row>
              </Stack>
            ) : !latePlans && (
              <Row>
                {copyable && <ButtonLink variant="primary" to={`/admin/campaigns/new?from=${encodeURIComponent(detail.campaign.id)}`}>複製為新活動</ButtonLink>}
                {actions.map((a) => (
                  <Button key={a} variant={actionVariant[a]} disabled={unsaved}
                    onClick={() => (actionsRequiringReason.includes(a) ? setPendingReasonAction(a)
                      : a === "approve-and-publish" && late ? setChoosingStart(true) : run(a))}>
                    {actionLabels[a]}
                  </Button>
                ))}
              </Row>
            )}
          </>
        )}
      </Stack>
    </Card>
  );

  const content = (
    <Stack gap={16}>
      {detail && !editable ? (
        <>
          <Alert tone="info">{canEdit(status) ? `${roles[op.role].label}只能查看活動內容，不能修改。` : `${statusLabel(detail.campaign.displayStatus)}的活動不能修改。`}</Alert>
          {detail.generation.source && <Muted>圖片來源：{detail.generation.source}</Muted>}
          <CampaignFacts draft={toDraft(detail.campaign)} refs={refs.data} image={image} />
        </>
      ) : (
        <>
          <Card>
            <Stack>
              <Heading level={2}>基本資料</Heading>
              <Field label="活動名稱" required>
                <Input value={draft.name} onChange={(e) => update({ name: e.target.value })} />
              </Field>
              <Field label="品牌" required>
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
                {brandStores.length > 0 && <Muted>沒有勾選時，所有門市都適用。</Muted>}
              </Fieldset>
              <Field label="活動文案" required>
                <TextArea value={draft.copy} onChange={(e) => update({ copy: e.target.value })} />
              </Field>
              <Muted>{copyLength(draft.copy)}／{COPY_MAX} 字</Muted>
              {reviewCopy(draft.copy).map(({ code, message }) => <Alert key={code} tone="warn">{message}</Alert>)}
              <ImageFields slots={campaignSlots} item={{ photoUrl: savedPhoto }} changes={images}
                onChange={(changes) => {
                  // 移除選用的圖片時，回到選用前的樣子
                  setImages(batch?.selected && changes.photo === null ? {} : changes);
                  setBatch(batch && { ...batch, selected: null });
                  setDirty(true);
                }} />
              {detail?.generation.source && images.photo === undefined && <Muted>圖片來源：{detail.generation.source}</Muted>}
              <GeneratedImages key={detail?.campaign.id ?? "new"} campaignId={detail?.campaign.id ?? null} generation={detail?.generation ?? null}
                draft={draft} batch={batch} autoStart={search.toString() === AUTO_IMAGE}
                onAutoStart={() => navigate(`/admin/campaigns/${id}`, { replace: true })} onBatch={setBatch} onSelected={() => setImages({})}
                onChange={(next) => setDetail(current => current?.campaign.id === next.campaign.id ? next : current)} />
            </Stack>
          </Card>
          <Card>
            <Stack>
              <Heading level={2}>任務內容</Heading>
              <Field label="任務模板" required>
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
                  {template.fields.length === 0 && <Muted>不需要另外設定。會員的完成條件：{getTaskTemplate(template.id)?.requirement({})}</Muted>}
                  {template.fields.map((f) => (
                    <TemplateFieldInput
                      key={f.key}
                      field={f}
                      fields={draft.templateFields}
                      onChange={(templateFields) => update({ templateFields })}
                    />
                  ))}
                  <MemberPreview draft={draft} image={image} />
                </>
              )}
            </Stack>
          </Card>
          <Card>
            <Stack>
              <Heading level={2}>期間與版位</Heading>
              <CampaignPeriod value={draft} onChange={update} templateId={draft.templateId} quota={draft.quota} today={refs.data.today} />
              <FieldRow>
                <Field label="版位（選填）">
                  <Select
                    placeholder="不指定"
                    value={draft.placement ?? ""}
                    onChange={(e) => update({ placement: (e.target.value || null) as Placement | null })}
                    options={placements.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </Field>
              </FieldRow>
              <Muted>列表置頂會排在活動或 U 問卷清單的最上方，不指定時仍會列在清單。首頁的「立即累點」與「為你推薦」由系統挑選，不能指定；「為你推薦」依會員的興趣與使用習慣挑選。</Muted>
            </Stack>
          </Card>
          <Card>
            <Stack>
              <Heading level={2}>獎勵與預算</Heading>
              <FieldRow>
                <Field label="獎勵點數" required>
                  <Input type="number" value={draft.reward ?? ""} onChange={(e) => update({ reward: num(e.target.value) })} />
                </Field>
                <Field label="名額" required>
                  <Input type="number" value={draft.quota ?? ""} onChange={(e) => update({ quota: num(e.target.value) })} />
                </Field>
                <Field label="預算（點）" required>
                  <Input type="number" value={draft.budget ?? ""} onChange={(e) => update({ budget: num(e.target.value) })} />
                </Field>
              </FieldRow>
              <BudgetEstimate draft={draft} />
              <Muted>預算依「獎勵 × 名額」自動帶入，也可以自己改。</Muted>
            </Stack>
          </Card>
          <Card>
            <GiveawayFields value={draft.giveaway} onChange={(giveaway) => update({ giveaway })} />
          </Card>
          <SaveBar>
            <Button variant="primary" onClick={() => save()} disabled={detail !== null && !dirty}>
              {detail ? "儲存修改" : "建立草稿"}
            </Button>
            {saveMessage ? <MessageAlert message={saveMessage} /> : detail && dirty && <Muted>有未儲存的修改</Muted>}
          </SaveBar>
        </>
      )}
    </Stack>
  );

  return (
    <Stack gap={16}>
      <BackToList />
      <Heading level={1}>{detail ? detail.campaign.name || "（未命名）" : "新增活動"}</Heading>
      {copied && <Alert tone="info">已帶入「{copied.name}」的內容，請重新填寫日期。建立草稿後才會儲存。</Alert>}
      {!detail && <Muted>標示「＊」的欄位在核准前都要填。內容還沒填完也可以先建立草稿，建立後會列出審核規則檢查結果。</Muted>}
      {participation.error && <Alert tone="danger">{participation.error}</Alert>}
      {detail && participation.data && <ParticipationStats campaign={detail.campaign} today={detail.today} data={participation.data} />}
      {side ? <SideLayout side={side} sideLabel="狀態與審核" label="活動內容">{content}</SideLayout> : content}

      {detail?.source && (
        <Card>
          <Stack>
            <Heading level={2}>AI 產生時的依據</Heading>
            <Muted>{detail.source.files.length > 0 ? `檔案：${detail.source.files.join("、")}。` : ""}這是剛產生時的紀錄，之後的修改不會更新。</Muted>
            <PlanSources sources={detail.source.fields} />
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
      {/* 問卷摘要與任務驗證紀錄要等會員參與後才有內容，草稿和待審核時不顯示 */}
      {showParticipation && savedTemplate?.survey && (
        <SurveySummary key={`survey-${detail.campaign.id}`} campaignId={detail.campaign.id} />
      )}
      {participation.data && <VerificationRecords data={participation.data} isPurchase={Boolean(savedTemplate?.purchase)} />}
    </Stack>
  );
}
