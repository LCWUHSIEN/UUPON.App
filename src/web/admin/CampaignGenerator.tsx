import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Violation } from "../../shared/campaign";
import {
  COPY_LIMIT_MAX, COPY_LIMIT_MIN, copyStyleIds, copyStyleProblem, copyStyles, KEYWORDS_MAX, missingRequired, optionalGaps, type CopyStyle,
} from "../../shared/campaign-candidates";
import { reviewGiveaway, type Giveaway } from "../../shared/giveaway";
import { can } from "../../shared/roles";
import { AiFailureDialog, isAiFailure } from "../AiFailureDialog";
import { api, ApiError, type Audience, type Brand, type Campaign, type TemplateInfo } from "../api";
import { statusLabel, statusTone } from "../labels";
import {
  Alert, Badge, BulletList, Button, ButtonLink, Card, Fact, Facts, Field, FieldRow, Heading, Input, Modal, ModalSection, Muted, RecordList, RecordRow, Row, SaveBar, Select,
  Stack, Text, TextArea, TextLink,
} from "../ui";
import { useLoad } from "../useLoad";
import { AutoPublishChoice } from "./AutoPublishChoice";
import { BackToList } from "./BackToList";
import { CampaignPeriod } from "./CampaignPeriod";
import { CandidateList, type Candidate } from "./CandidateList";
import { GiveawayFields } from "./GiveawayFields";
import { AUTO_IMAGE } from "./GeneratedImages";
import { useOperator } from "./operator";

interface Brief {
  brandId: string; audienceId: string | null; keywords: string; templateId: string; constraints: string;
  publishDate: string | null; startDate: string | null; endDate: string | null;
  budget: number | null; reward: number | null; giveaway: Giveaway | null; copyLimit: number | null; copyStyle: CopyStyle | null; autoPublish: boolean;
}
interface CreatedItem { campaign: Campaign; violations: Violation[]; autoPublished: boolean; toConfirm: string[] }
/** planId 是這次產生的編號，時間軸用來只顯示這一批 */
interface Created { planId: string; items: CreatedItem[] }

const emptyBrief: Brief = {
  brandId: "", audienceId: null, keywords: "", templateId: "", constraints: "", publishDate: null, startDate: null, endDate: null,
  budget: null, reward: null, giveaway: null, copyLimit: COPY_LIMIT_MAX, copyStyle: null, autoPublish: false,
};
/** 從方案建立的活動，第一次打開時自動產生一張圖片 */
const withFirstImage = (id: string) => `/admin/campaigns/${id}?${AUTO_IMAGE}`;
const num = (value: string) => (value === "" ? null : Number(value));
const post = <T,>(path: string, body: unknown) => api<T>(`/admin/campaign-candidates${path}`, { method: "POST", body });

/** 輸入關鍵字一次得到 3 個方案，選中的才建立活動（ADR 0037）。方案只暫存在畫面；失敗時保留輸入與已產生的方案。 */
export function CampaignGenerator() {
  const navigate = useNavigate();
  const mayPublish = can(useOperator().role, "campaign-review");
  const refs = useLoad(async () => {
    const [brands, audiences, templates, options, settings] = await Promise.all([
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ items: Audience[] }>("/admin/audiences"),
      api<{ templates: TemplateInfo[] }>("/templates"),
      api<{ ai: { simulated: boolean } }>("/admin/campaign-candidates/options"),
      api<{ displayTime: string }>("/settings"),
    ]);
    return { brands: brands.items, audiences: audiences.items, templates: templates.templates, simulated: options.ai.simulated, today: settings.displayTime.slice(0, 10) };
  }, []);
  const [form, setForm] = useState(emptyBrief);
  /** 已產生的方案與產生時的需求。之後改了表單，也要照當時的需求換版本與建立 */
  const [result, setResult] = useState<{ brief: Brief; candidates: Candidate[] } | null>(null);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [view, setView] = useState<"form" | "candidates">("form");
  const [created, setCreated] = useState<Created | null>(null);
  const [asking, setAsking] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<"generate" | "create" | number | null>(null);
  const [error, setError] = useState<{ text: string; items: string[]; cause: unknown } | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [view, created]);

  const set = (patch: Partial<Brief>) => {
    setForm((f) => ({ ...f, ...patch }));
    setConfirmed(false);
    setError(null);
  };
  const show = (next: typeof view) => { setView(next); setError(null); };

  const brand = refs.data?.brands.find((b) => b.id === form.brandId);
  const template = refs.data?.templates.find((t) => t.id === form.templateId);
  const brandStyleProblem = brand ? copyStyleProblem("brand", brand.voice) : null;
  const gaps = optionalGaps(form);

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError({ text: e instanceof Error ? e.message : String(e), items: !isAiFailure(e) && e instanceof ApiError ? e.violations.map((v) => v.message) : [], cause: e });
    } finally {
      setBusy(null);
    }
  };

  const generate = () => run("generate", async () => {
    setAsking(false);
    setConfirmed(true);
    const brief = { ...form, autoPublish: mayPublish && form.autoPublish };
    const { candidates } = await post<{ candidates: Candidate[] }>("", brief);
    setResult({ brief, candidates });
    setSelected([]);
    setConfirmed(false);
    setView("candidates");
  });

  /** 先檢查必填，再告知留空的選填欄位；AI 失敗後重試時不再問一次 */
  const submit = () => {
    const missing = missingRequired(form);
    const items = [
      ...(missing.length > 0 ? [`還沒填寫：${missing.join("、")}`] : []),
      ...(form.copyLimit === null || !Number.isInteger(form.copyLimit) || form.copyLimit < COPY_LIMIT_MIN || form.copyLimit > COPY_LIMIT_MAX
        ? [`文案字數請填 ${COPY_LIMIT_MIN} 到 ${COPY_LIMIT_MAX} 的整數`] : []),
      ...(template && form.reward !== null && (form.reward < template.minReward || form.reward > template.maxReward)
        ? [`會員回饋點數是每人拿到的點數，${template.name}須為 ${template.minReward}–${template.maxReward} 點`] : []),
      ...reviewGiveaway(form.giveaway).map((v) => v.message),
    ];
    if (items.length > 0) setError({ text: "還不能產生方案：", items, cause: null });
    else if (gaps && !confirmed) setAsking(true);
    else void generate();
  };

  const replace = (index: number) => result && run(index, async () => {
    const text = ({ angle, name, copy }: Candidate) => ({ angle, name, copy });
    const { candidate } = await post<{ candidate: Candidate }>("/replacement", {
      brief: result.brief, kept: result.candidates.filter((_, i) => i !== index).map(text), replaced: text(result.candidates[index]),
    });
    setResult({ ...result, candidates: result.candidates.map((c, i) => (i === index ? candidate : c)) });
    // 換了內容就要重新決定選不選
    setSelected((s) => result.candidates.map((_, i) => i !== index && Boolean(s[i])));
  });

  const chosen = result?.candidates.filter((_, i) => selected[i]) ?? [];
  const create = () => result && run("create", async () => {
    const { planId, items } = await post<Created>("/campaigns", {
      brief: result.brief,
      candidates: chosen.map(({ angle, name, copy, copyStyle, storeIds, reward, quota, placement }) => ({ angle, name, copy, copyStyle, storeIds, reward, quota, placement })),
    });
    if (items.length === 1) navigate(withFirstImage(items[0].campaign.id));
    else setCreated({ planId, items });
  });

  const simulated = refs.data && (
    <Row><Badge tone="warn">{refs.data.simulated ? "模擬 AI：只驗證操作流程，方案內容由規則產生" : "由 AI 產生，請確認內容"}</Badge></Row>
  );
  const failure = error && <Alert tone="danger" items={error.items}>{error.text}</Alert>;

  if (created) return <CreatedCampaigns {...created} />;

  if (view === "candidates" && result) {
    const { brief, candidates } = result;
    return (
      <Stack gap={16}>
        <BackToList />
        <Heading level={1}>選擇活動方案</Heading>
        {simulated}
        <Text>選一個或多個方案建立活動{brief.autoPublish ? "" : "，建立後進入待審核"}。沒有選的方案不會保存，離開這一頁就會消失。</Text>
        <Card>
          <Facts wide>
            <Fact label="合作品牌">{refs.data?.brands.find((b) => b.id === brief.brandId)?.name}</Fact>
            <Fact label="關鍵字">{brief.keywords}</Fact>
            <Fact label="活動期間">{`${brief.startDate} – ${brief.endDate}`}</Fact>
            <Fact label="預算">{`${brief.budget?.toLocaleString("en-US")} 點`}</Fact>
          </Facts>
        </Card>
        {brief.autoPublish && (
          <Alert tone="warn">{brief.reward === null
            ? "獎勵由 AI 建議，所以這次不會自動發布，建立後停在待審核。"
            : "這次選了自動發布：通過審核規則的方案，建立後會直接發布。"}</Alert>
        )}
        <CandidateList candidates={candidates} giveaway={brief.giveaway} selected={selected} disabled={busy !== null} replacing={typeof busy === "number" ? busy : null}
          onSelect={(index, checked) => setSelected((s) => candidates.map((_, i) => (i === index ? checked : Boolean(s[i]))))} onReplace={(index) => void replace(index)} />
        <AiFailureDialog error={error?.cause} />
        <SaveBar>
          {failure}
          <Button variant="primary" disabled={busy !== null || chosen.length === 0} onClick={() => void create()}>
            {busy === "create" ? "建立中…" : chosen.length === 0 ? "請先選擇方案" : `建立 ${chosen.length} 個活動`}
          </Button>
          <Button disabled={busy !== null} onClick={() => show("form")}>返回修改需求</Button>
        </SaveBar>
      </Stack>
    );
  }

  return (
    <Stack gap={16}>
      <BackToList />
      <Heading level={1}>用關鍵字產生活動</Heading>
      <Muted>填寫關鍵字與活動條件，一次得到 3 個方案，選中的才建立活動。</Muted>
      {simulated}
      {refs.error && <Alert tone="danger">{refs.error}</Alert>}
      <Card>
        <Stack>
          <Heading level={2}>品牌與關鍵字</Heading>
          <FieldRow>
            <Field label="合作品牌" required>
              <Select value={form.brandId} placeholder="請選擇" options={(refs.data?.brands ?? []).map((b) => ({ value: b.id, label: b.name }))}
                onChange={(e) => {
                  const voice = refs.data?.brands.find((b) => b.id === e.target.value)?.voice ?? "";
                  // 換成沒有語氣的品牌時，品牌專屬不能再選
                  set({ brandId: e.target.value, copyStyle: copyStyleProblem(form.copyStyle, voice) ? null : form.copyStyle });
                }} />
            </Field>
            <Field label="目標客群（選填）">
              <Select value={form.audienceId ?? ""} placeholder="不指定" onChange={(e) => set({ audienceId: e.target.value || null })}
                options={(refs.data?.audiences ?? []).map((a) => ({ value: a.id, label: a.name }))} />
            </Field>
          </FieldRow>
          <Field label="關鍵字" required>
            <Input value={form.keywords} maxLength={KEYWORDS_MAX} placeholder="例如：冬季新品、熱拿鐵、下午茶" onChange={(e) => set({ keywords: e.target.value })} />
          </Field>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>文案與其他限制</Heading>
          <FieldRow>
            <Field label={`文案字數上限（${COPY_LIMIT_MIN}–${COPY_LIMIT_MAX}）`}>
              <Input type="number" value={form.copyLimit ?? ""} onChange={(e) => set({ copyLimit: num(e.target.value) })} />
            </Field>
            <Field label="文案風格（選填）">
              <Select value={form.copyStyle ?? ""} placeholder="由 AI 建議" onChange={(e) => set({ copyStyle: (e.target.value || null) as CopyStyle | null })}
                options={copyStyleIds.filter((id) => id !== "brand" || (brand && !brandStyleProblem)).map((id) => ({ value: id, label: copyStyles[id] }))} />
            </Field>
          </FieldRow>
          {!brand && <Muted>選了合作品牌後，才能確認可不可以選「品牌專屬」。</Muted>}
          {brandStyleProblem && <Alert tone="info">{brandStyleProblem}可以到<TextLink to="/admin/catalog">品牌與門市</TextLink>填寫。</Alert>}
          <Field label="限制（選填，例如：名額 20、只在大安店、清單置頂）">
            <TextArea value={form.constraints} maxLength={300} onChange={(e) => set({ constraints: e.target.value })} />
          </Field>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>任務、期間與預算</Heading>
          <FieldRow>
            <Field label="任務模板" required>
              <Select value={form.templateId} placeholder="請選擇" onChange={(e) => set({ templateId: e.target.value })}
                options={(refs.data?.templates ?? []).map((t) => ({ value: t.id, label: t.name }))} />
            </Field>
            <Field label="會員回饋點數（選填）">
              <Input type="number" value={form.reward ?? ""} onChange={(e) => set({ reward: num(e.target.value) })} />
            </Field>
          </FieldRow>
          {template && <Muted>{template.name}：獎勵 {template.minReward}–{template.maxReward} 點，活動最長 {template.maxDays} 天。</Muted>}
          <Muted>會員回饋點數是每位會員完成後拿到的點數，預算是整個活動最多發出的總點數。例如每人 50 點、預算 5,000 點，最多 100 人領到。</Muted>
          <CampaignPeriod value={form} onChange={set} templateId={form.templateId || null} quota={null} today={refs.data?.today ?? null}>
            <Field label="預算（點）" required>
              <Input type="number" value={form.budget ?? ""} onChange={(e) => set({ budget: num(e.target.value) })} />
            </Field>
          </CampaignPeriod>
        </Stack>
      </Card>
      <Card>
        <GiveawayFields value={form.giveaway} onChange={(giveaway) => set({ giveaway })} />
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>產生後怎麼處理</Heading>
          {mayPublish ? (
            <AutoPublishChoice value={form.autoPublish} onChange={(autoPublish) => set({ autoPublish })} rules={[
              "會員回饋點數要自己填；由 AI 建議時停在待審核，由你確認。",
              "必須通過和人工審核相同的規則，例如獎勵 × 名額不能超過預算。",
              "未通過時不會發布，停在待審核，並列出要修正的地方。",
              "有另外填寫發布日時，到那一天會員才看得到；開始日已過則不會自動發布。",
            ]} />
          ) : <Text>選中的方案建立後會進入待審核，由審核者或管理者核准並發布，或退回修改。</Text>}
        </Stack>
      </Card>
      <Modal title="有些欄位沒有填" isOpen={asking} onClose={() => setAsking(false)}>
        {gaps && gaps.ai.length > 0 && (
          <ModalSection title="由 AI 建議"><BulletList items={gaps.ai} /></ModalSection>
        )}
        {gaps?.noGiveaway && (
          <ModalSection title="沒有贈品"><Text>沒有填贈品，活動不會提到贈品。</Text></ModalSection>
        )}
        <Row align="end">
          <Button onClick={() => setAsking(false)}>返回填寫</Button>
          <Button variant="primary" onClick={() => void generate()}>確認並產生</Button>
        </Row>
      </Modal>
      {/* 失敗說明放在按鈕旁邊：操作列固定在畫面底部，不用捲動就看得到 */}
      <AiFailureDialog error={error?.cause} />
      <SaveBar>
        {failure}
        <Button variant="primary" disabled={busy !== null} onClick={submit}>
          {busy === "generate" ? "產生中…" : isAiFailure(error?.cause) ? "重試" : result ? "重新產生 3 個方案" : "產生 3 個方案"}
        </Button>
        {result && <Button disabled={busy !== null} onClick={() => show("candidates")}>查看已產生的方案</Button>}
        <ButtonLink to="/admin/campaigns/new">手動建立活動</ButtonLink>
      </SaveBar>
    </Stack>
  );
}

function CreatedCampaigns({ planId, items }: Created) {
  const published = items.filter((i) => i.autoPublished).length;
  return (
    <Stack gap={16}>
      <BackToList />
      <Heading level={1}>{`已建立 ${items.length} 個活動`}</Heading>
      <Text>{published > 0 ? `${published} 個已自動核准，${items.length - published} 個等待審核。` : "都在等待審核。"}</Text>
      <Card>
        <RecordList>
          {items.map(({ campaign: c, violations, toConfirm }) => (
            <RecordRow key={c.id} end={<Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge>}>
              <TextLink to={withFirstImage(c.id)}>{c.name}</TextLink>
              {toConfirm.length > 0 && <Muted>AI 建議，請確認：{toConfirm.join("、")}</Muted>}
              {violations.length > 0 && <Muted>還不能核准：{violations.map((v) => v.message).join("；")}</Muted>}
            </RecordRow>
          ))}
        </RecordList>
      </Card>
      <Row>
        <ButtonLink variant="primary" to="/admin">查看活動清單</ButtonLink>
        <ButtonLink to={`/admin/campaigns/calendar?plan=${planId}`}>在時間軸上查看</ButtonLink>
      </Row>
    </Stack>
  );
}
