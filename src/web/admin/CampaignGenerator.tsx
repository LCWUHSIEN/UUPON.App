import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { BudgetEstimate } from "../../shared/campaign-draft";
import { canRequestAutoPublish } from "../../shared/lifecycle";
import { api, ApiError, type Brand, type TemplateInfo } from "../api";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Field,
  Heading,
  Input,
  Row,
  Select,
  Stack,
  Text,
  TextArea,
} from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";

interface Audience { id: string; name: string }
interface GenerateResult {
  campaign: { id: string };
  violations: { message: string }[];
  autoPublished: boolean;
  estimate: BudgetEstimate;
}

/** 輸入行銷需求，由 AI 產生可編修的活動草稿。失敗時保留所有輸入，可重試或手動建立。 */
export function CampaignGenerator() {
  const navigate = useNavigate();
  const op = useOperator();
  const mayAutoPublish = canRequestAutoPublish(op.role);
  const refs = useLoad(async () => {
    const [brands, audiences, templates, options] = await Promise.all([
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ items: Audience[] }>("/admin/audiences"),
      api<{ templates: TemplateInfo[] }>("/templates"),
      api<{ ai: { simulated: boolean } }>("/admin/campaign-draft/options"),
    ]);
    return { brands: brands.items, audiences: audiences.items, templates: templates.templates, simulated: options.ai.simulated };
  }, []);
  const [form, setForm] = useState({
    brandId: "", audienceId: "", goal: "", startDate: "", endDate: "", budget: "", templateId: "", constraints: "",
    autoPublish: false,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ text: string; items: string[]; aiFailed: boolean } | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await api<GenerateResult>("/admin/campaign-draft", {
        method: "POST",
        body: {
          actor: op.name, brandId: form.brandId, audienceId: form.audienceId || null, goal: form.goal,
          startDate: form.startDate, endDate: form.endDate, budget: form.budget === "" ? null : Number(form.budget),
          templateId: form.templateId, constraints: form.constraints,
          autoPublish: mayAutoPublish && form.autoPublish, role: op.role,
        },
      });
      navigate(`/admin/campaigns/${result.campaign.id}`);
    } catch (e) {
      const aiFailed = e instanceof ApiError && e.violations.some((v) => v.code === "ai-unavailable");
      setError({ text: e instanceof Error ? e.message : String(e), items: e instanceof ApiError && !aiFailed ? e.violations.map((v) => v.message) : [], aiFailed });
    } finally {
      setPending(false);
    }
  };

  return (
    <Stack gap={16}>
      <Heading level={1}>AI 產生活動草稿</Heading>
      {refs.data && (
        <Badge tone="warn">{refs.data.simulated ? "模擬 AI：只驗證操作流程，草稿內容由規則產生" : "由 AI 產生，請確認內容"}</Badge>
      )}
      {refs.error && <Alert tone="danger">{refs.error}</Alert>}
      {error && (
        <Alert tone="danger" items={error.items}>
          {error.text}
        </Alert>
      )}
      {error?.aiFailed && (
        <Row>
          <Button onClick={() => void submit()} disabled={pending}>重試</Button>
          <ButtonLink to="/admin/campaigns/new">手動建立活動</ButtonLink>
        </Row>
      )}
      <Card>
        <Stack>
          <Row gap={12}>
            <Field label="品牌">
              <Select value={form.brandId} placeholder="請選擇" onChange={(e) => set({ brandId: e.target.value })}
                options={(refs.data?.brands ?? []).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="目標客群">
              <Select value={form.audienceId} placeholder="不指定" onChange={(e) => set({ audienceId: e.target.value })}
                options={(refs.data?.audiences ?? []).map((a) => ({ value: a.id, label: a.name }))} />
            </Field>
            <Field label="任務模板">
              <Select value={form.templateId} placeholder="請選擇" onChange={(e) => set({ templateId: e.target.value })}
                options={(refs.data?.templates ?? []).map((t) => ({ value: t.id, label: t.name }))} />
            </Field>
          </Row>
          <Field label="行銷目標">
            <Input value={form.goal} maxLength={200} onChange={(e) => set({ goal: e.target.value })} />
          </Field>
          <Row gap={12}>
            <Field label="開始日">
              <Input type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
            </Field>
            <Field label="結束日">
              <Input type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
            </Field>
            <Field label="預算（點）">
              <Input type="number" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
            </Field>
          </Row>
          <Field label="限制（選填，例如：獎勵 40 點、名額 20、只在大安店、放首頁）">
            <TextArea value={form.constraints} maxLength={300} onChange={(e) => set({ constraints: e.target.value })} />
          </Field>
          {mayAutoPublish ? (
            <Checkbox
              label="通過審核規則後由系統自動核准並發布（不經人工核准，活動紀錄會標明系統自動發布）"
              checked={form.autoPublish}
              onChange={(autoPublish) => set({ autoPublish })}
            />
          ) : (
            <Text>自動發布只有審核者可以選擇。產生的草稿請送審，由審核者核准並發布。</Text>
          )}
          <Row>
            <Button variant="primary" disabled={pending} onClick={() => void submit()}>
              {pending ? "產生中…" : "產生草稿"}
            </Button>
            <ButtonLink to="/admin/campaigns/new">手動建立活動</ButtonLink>
          </Row>
        </Stack>
      </Card>
    </Stack>
  );
}
