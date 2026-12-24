import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { BudgetEstimate } from "../../shared/campaign-draft";
import { api, ApiError, type Brand, type TemplateInfo } from "../api";
import {
  Alert,
  Badge,
  BulletList,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Field,
  FieldRow,
  Heading,
  Input,
  SaveBar,
  Select,
  Stack,
  Text,
  TextArea,
} from "../ui";
import { AiFailureDialog, isAiFailure } from "../AiFailureDialog";
import { can } from "../../shared/roles";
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
  const mayPublish = can(op.role, "campaign-review");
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
  const [error, setError] = useState<{ text: string; items: string[]; cause: unknown } | null>(null);
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setError(null);
  };

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await api<GenerateResult>("/admin/campaign-draft", {
        method: "POST",
        operator: op,
        body: {
          actor: op.name, brandId: form.brandId, audienceId: form.audienceId || null, goal: form.goal,
          startDate: form.startDate, endDate: form.endDate, budget: form.budget === "" ? null : Number(form.budget),
          templateId: form.templateId, constraints: form.constraints,
          autoPublish: mayPublish && form.autoPublish,
        },
      });
      navigate(`/admin/campaigns/${result.campaign.id}`);
    } catch (e) {
      setError({ text: e instanceof Error ? e.message : String(e), items: !isAiFailure(e) && e instanceof ApiError ? (e as ApiError).violations.map((v) => v.message) : [], cause: e });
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
      <Card>
        <Stack>
          <Heading level={2}>品牌與目標</Heading>
          <FieldRow>
            <Field label="品牌">
              <Select value={form.brandId} placeholder="請選擇" onChange={(e) => set({ brandId: e.target.value })}
                options={(refs.data?.brands ?? []).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="目標客群">
              <Select value={form.audienceId} placeholder="不指定" onChange={(e) => set({ audienceId: e.target.value })}
                options={(refs.data?.audiences ?? []).map((a) => ({ value: a.id, label: a.name }))} />
            </Field>
          </FieldRow>
          <Field label="行銷目標">
            <Input value={form.goal} maxLength={200} onChange={(e) => set({ goal: e.target.value })} />
          </Field>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>任務、期間與預算</Heading>
          <Field label="任務模板">
            <Select value={form.templateId} placeholder="請選擇" onChange={(e) => set({ templateId: e.target.value })}
              options={(refs.data?.templates ?? []).map((t) => ({ value: t.id, label: t.name }))} />
          </Field>
          <FieldRow>
            <Field label="開始日">
              <Input type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
            </Field>
            <Field label="結束日">
              <Input type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
            </Field>
            <Field label="預算（點）">
              <Input type="number" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
            </Field>
          </FieldRow>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>其他限制</Heading>
          <Field label="限制（選填，例如：獎勵 40 點、名額 20、只在大安店、放首頁）">
            <TextArea value={form.constraints} maxLength={300} onChange={(e) => set({ constraints: e.target.value })} />
          </Field>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>產生後怎麼處理</Heading>
          {mayPublish ? (
            <>
              <Text>AI 產生的活動會進入待審核，由你核准並發布或退回。也可以選擇自動發布：</Text>
              <Checkbox
                label="通過審核規則後由系統自動核准並發布（不經人工核准，活動紀錄會標明系統自動發布）"
                checked={form.autoPublish}
                onChange={(autoPublish) => set({ autoPublish })}
              />
              <BulletList items={[
                "必須通過和人工審核相同的規則，例如獎勵 × 名額不能超過預算。",
                "未通過時不會發布，停在待審核，並列出要修正的地方。",
                "只影響這一次產生的活動；發布後隨時可以下架。",
              ]} />
            </>
          ) : <Text>AI 產生的活動會進入待審核，由審核者或管理者核准並發布，或退回修改。</Text>}
        </Stack>
      </Card>
      {/* 失敗說明放在按鈕旁邊：操作列固定在畫面底部，不用捲動就看得到 */}
      <AiFailureDialog error={error?.cause} />
      <SaveBar>
        {error && <Alert tone="danger" items={error.items}>{error.text}</Alert>}
        <Button variant="primary" disabled={pending} onClick={() => void submit()}>
          {pending ? "產生中…" : isAiFailure(error?.cause) ? "重試" : "產生草稿"}
        </Button>
        <ButtonLink to="/admin/campaigns/new">手動建立活動</ButtonLink>
      </SaveBar>
    </Stack>
  );
}
