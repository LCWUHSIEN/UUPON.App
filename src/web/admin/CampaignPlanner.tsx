import { useState } from "react";
import type { Violation } from "../../shared/campaign";
import type { FieldSources } from "../../shared/campaign-plan";
import { documentAccept, documentFormats, MAX_DOCUMENTS, MAX_DOCUMENTS_BYTES, textDocumentAccept, textDocumentFormats } from "../../shared/documents";
import { effectivePublishDate } from "../../shared/schedule";
import { can } from "../../shared/roles";
import { AiFailureDialog, isAiFailure } from "../AiFailureDialog";
import { api, sendForm, type Campaign } from "../api";
import { statusLabel, statusTone, taskTemplateName } from "../labels";
import {
  Alert, Badge, BulletList, Button, ButtonLink, Card, Disclosure, Fact, Facts, Field, FileDrop, Heading, Muted, RecordList, RecordRow,
  Row, SaveBar, Stack, Text, TextArea, TextLink,
} from "../ui";
import { useLoad } from "../useLoad";
import { useOperator } from "./operator";
import { AutoPublishChoice } from "./AutoPublishChoice";
import { BackToList } from "./BackToList";
import { PlanSources } from "./PlanSources";
import { prepareImage } from "./prepareImage";

interface PlanItem { campaign: Campaign; violations: Violation[]; autoPublished: boolean; sources: FieldSources; toConfirm: string[] }
interface PlanResult { planId: string; items: PlanItem[]; skipped: { title: string; reason: string }[] }

/** 手機拍的照片很大，超過這個大小就先縮小；要保留小字，所以長邊比商品圖大 */
const SHRINK_ABOVE = 1_000_000;
const PHOTO_EDGE = 2400;
const amount = (value: number | null, unit: string) => value === null ? "未填寫" : ` ${value.toLocaleString("en-US")} ${unit}`;
const sizeText = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;

/** 上傳企劃文件並打字補充，由 AI 拆成多個活動、安排日期。失敗時保留檔案與說明。 */
export function CampaignPlanner() {
  const op = useOperator();
  const mayPublish = can(op.role, "campaign-review");
  const options = useLoad(() => api<{ ai: { simulated: boolean } }>("/admin/campaign-plan/options"), []);
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [autoPublish, setAutoPublish] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<PlanResult | null>(null);

  const pick = async (picked: File[]) => {
    setError(null);
    try {
      const ready = await Promise.all(picked.map(async (file) => {
        if (!file.type.startsWith("image/") || file.size <= SHRINK_ABOVE) return file;
        return new File([await prepareImage(file, { maxEdge: PHOTO_EDGE, transparent: false })], file.name);
      }));
      const next = [...files, ...ready];
      if (next.length > MAX_DOCUMENTS) throw new Error(`一次最多上傳 ${MAX_DOCUMENTS} 個檔案。`);
      if (next.reduce((sum, f) => sum + f.size, 0) > MAX_DOCUMENTS_BYTES) throw new Error(`檔案太大，合計上限是 ${MAX_DOCUMENTS_BYTES / 1_000_000} MB。`);
      setFiles(next);
    } catch (e) {
      setError(e);
    }
  };

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("actor", op.name);
      form.append("note", note);
      form.append("autoPublish", String(mayPublish && autoPublish));
      for (const file of files) form.append("files", file);
      setResult(await sendForm<PlanResult>("/admin/campaign-plan", form, op));
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  };

  if (result) return <PlanResults result={result} onRestart={() => { setResult(null); setFiles([]); setNote(""); setAutoPublish(false); }} />;
  const simulated = options.data?.ai.simulated;
  const message = error instanceof Error ? error.message : error ? String(error) : null;
  return (
    <Stack gap={16}>
      <BackToList />
      <Heading level={1}>從文件產生活動</Heading>
      <Row>
        {options.data && <Badge tone="warn">{simulated ? "模擬 AI：只驗證操作流程" : "由 AI 產生，請確認內容"}</Badge>}
        <TextLink to="/admin/campaigns/generate">改用表單填寫</TextLink>
      </Row>
      <Card>
        <Stack>
          <Heading level={2}>上傳文件</Heading>
          <FileDrop label="選擇檔案，或拖到這裡" accept={simulated ? textDocumentAccept : documentAccept} disabled={pending} onPick={(picked) => void pick(picked)}
            hint={`${simulated ? textDocumentFormats : documentFormats}；最多 ${MAX_DOCUMENTS} 個，合計 ${MAX_DOCUMENTS_BYTES / 1_000_000} MB。${simulated ? "圖片與 PDF 要接上真實 AI 才能讀。" : "Word 與 Excel 請先另存成 PDF。"}`} />
          {files.length > 0 && (
            <RecordList>
              {files.map((file, i) => (
                <RecordRow key={`${file.name}-${i}`} end={<Button disabled={pending} name={`移除${file.name}`} onClick={() => setFiles(files.filter((_, at) => at !== i))}>移除</Button>}>
                  <Text>{file.name}</Text><Muted>{sizeText(file.size)}</Muted>
                </RecordRow>
              ))}
            </RecordList>
          )}
          <Alert tone="warn">請只上傳示範用的虛構內容，不要上傳真實企劃、合約或會員資料：檔案會送給 AI 服務，免費方案可能將內容用於改進產品。</Alert>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>補充說明</Heading>
          <Field label="補充說明（選填；和文件不同時，以這裡為準）">
            <TextArea value={note} maxLength={1000} rows={4} placeholder="例如：先做一月的活動，雲豆咖啡延到 1/12 開始，預算 5000 點" onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Muted>也可以不上傳檔案，只打字描述想做的活動。</Muted>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Heading level={2}>產生後怎麼處理</Heading>
          <Text>一份文件可以產生多個活動，由 AI 安排日期，產生後可以在活動時間軸調整。</Text>
          {mayPublish ? (
            <AutoPublishChoice value={autoPublish} onChange={setAutoPublish} rules={[
              "日期、獎勵或預算只要有一項不是文件或補充說明寫明的，就停在待審核，由你確認。",
              "還沒到發布日的活動會排程，會員看得到之前都可以取消排程。",
            ]} />
          ) : <Text>AI 產生的活動會進入待審核，由審核者或管理者核准並發布，或退回修改。</Text>}
        </Stack>
      </Card>
      <AiFailureDialog error={error} />
      <SaveBar>
        {message && <Alert tone="danger">{message}</Alert>}
        <Button variant="primary" disabled={pending || (files.length === 0 && note.trim() === "")} onClick={() => void submit()}>
          {pending ? "AI 閱讀中…" : isAiFailure(error) ? "重試" : "產生活動"}
        </Button>
        {pending && <Muted>檔案較多時可能需要一分鐘。</Muted>}
      </SaveBar>
    </Stack>
  );
}

function PlanResults({ result: { planId, items, skipped }, onRestart }: { result: PlanResult; onRestart: () => void }) {
  const published = items.filter((i) => i.autoPublished).length;
  return (
    <Stack gap={16}>
      <Heading level={1}>{items.length > 0 ? `已建立 ${items.length} 個活動` : "沒有建立活動"}</Heading>
      {items.length > 0
        ? <Text>{published > 0 ? `${published} 個已自動核准，${items.length - published} 個等待審核。` : "都在等待審核。"}</Text>
        : <Text>沒有讀到可以建立的活動。請確認文件內容，或在補充說明寫出品牌與想做的活動。</Text>}
      <Row>
        {items.length > 0 && <ButtonLink variant="primary" to={`/admin/campaigns/calendar?plan=${planId}`}>在時間軸上查看</ButtonLink>}
        <Button onClick={onRestart}>再產生一批</Button>
      </Row>
      {items.map((item) => <PlanResultCard key={item.campaign.id} item={item} />)}
      {skipped.length > 0 && (
        <Card>
          <Heading level={2}>沒有建立的項目</Heading>
          <BulletList items={skipped.map((s) => `${s.title}：${s.reason}`)} />
        </Card>
      )}
    </Stack>
  );
}

function PlanResultCard({ item: { campaign: c, violations, sources, toConfirm } }: { item: PlanItem }) {
  const [open, setOpen] = useState(false);
  return (
    <Card testId="plan-item">
      <Stack>
        <Row align="between">
          <Heading level={2}>{c.name}</Heading>
          <Badge tone={statusTone[c.displayStatus]}>{statusLabel(c.displayStatus)}</Badge>
        </Row>
        <Facts wide>
          <Fact label="任務模板">{taskTemplateName(c.templateId)}</Fact>
          <Fact label="期間">{c.startDate ?? "未填寫"} – {c.endDate ?? "未填寫"}{c.publishDate && `（${effectivePublishDate(c)} 發布）`}</Fact>
          <Fact label="獎勵與預算">{`獎勵${amount(c.reward, "點")}，名額${amount(c.quota, "個")}，預算${amount(c.budget, "點")}`}</Fact>
        </Facts>
        {toConfirm.length > 0 && <Alert tone="warn">請確認{toConfirm.join("、")}：文件沒有明確寫出。</Alert>}
        {violations.length > 0 && <Alert tone="warn" items={violations.map((v) => v.message)}>還不能核准：</Alert>}
        <Disclosure summary="查看每個欄位的依據" isOpen={open} onOpenChange={setOpen}><PlanSources sources={sources} /></Disclosure>
        <Row><ButtonLink to={`/admin/campaigns/${c.id}`}>查看活動</ButtonLink></Row>
      </Stack>
    </Card>
  );
}
