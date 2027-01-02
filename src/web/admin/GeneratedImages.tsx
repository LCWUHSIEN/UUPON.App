import { useEffect, useRef, useState } from "react";
import type { CampaignDraft } from "../../shared/campaign";
import { GENERATION_LIMIT, imageCompositions, imageTheme, MISSING_THEME_MESSAGE, type ImageGeneration } from "../../shared/images";
import { api, type CampaignDetail } from "../api";
import { Alert, Button, ImagePreview, Muted, Row, Stack } from "../ui";

/** 網址帶有這個參數時，打開活動頁就自動產生第一張圖片 */
export const AUTO_IMAGE = "generate=image";

/** 還沒建立草稿時產生的候選圖片；selected 是選用的那一張，建立草稿時才一起儲存 */
export interface ImageBatch {
  id: string;
  generation: ImageGeneration;
  selected: ImageGeneration["choices"][number] | null;
}

/** 依畫面上目前填的品牌、活動名稱與文案產生候選圖片。只產生圖片，不會儲存活動或建立草稿。從活動方案建立後進來時，自動先產生第一張（autoStart）。 */
export function GeneratedImages({ campaignId, generation, draft, batch, autoStart, onAutoStart, onBatch, onSelected, onChange }: {
  /** 還沒建立草稿時是 null，候選圖片放在 batch */
  campaignId: string | null;
  generation: ImageGeneration | null;
  draft: CampaignDraft;
  batch: ImageBatch | null;
  autoStart: boolean;
  /** 開始自動產生時呼叫，由頁面清除標記，重新整理才不會再用一次額度 */
  onAutoStart: () => void;
  onBatch: (next: ImageBatch) => void;
  /** 選用了產生的圖片，取代還沒儲存的上傳圖片 */
  onSelected: () => void;
  onChange: (next: CampaignDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { count, choices, notice } = generation ?? batch?.generation ?? { count: 0, choices: [], notice: "" };
  const hasTheme = imageTheme(draft) !== "";

  async function request(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "無法更新圖片");
    } finally {
      setBusy(false);
    }
  }

  const generate = () => request(async () => {
    const theme = { name: draft.name, copy: draft.copy, brandId: draft.brandId };
    if (campaignId) {
      onChange(await api<CampaignDetail>(`/admin/campaigns/${campaignId}/images`, { method: "POST", body: { count, theme } }));
    } else {
      const next = await api<Omit<ImageBatch, "selected">>("/admin/image-batches", { method: "POST", body: { batchId: batch?.id ?? null, count, theme } });
      onBatch({ ...next, selected: batch?.selected ?? null });
    }
  });

  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    onAutoStart();
    if (count === 0 && hasTheme) void generate();
  });

  const select = (choice: ImageGeneration["choices"][number]) => request(async () => {
    if (campaignId) onChange(await api<CampaignDetail>(`/admin/campaigns/${campaignId}/images/select`, { method: "POST", body: { imageId: choice.id } }));
    else if (batch) onBatch({ ...batch, selected: choice });
    onSelected();
  });

  const selectedIndex = choices.findIndex((choice) => choice.id === batch?.selected?.id);
  return <Stack gap={8}>
    <Row>
      <Button disabled={busy || !hasTheme || count >= GENERATION_LIMIT} onClick={generate}>{busy ? "處理中…" : "產生圖片"}</Button>
      <Muted>已產生 {count}／{GENERATION_LIMIT} 張。每張 AI 圖片都會使用額度。</Muted>
    </Row>
    {busy && started.current && count === 0 && <Alert tone="info">正在自動產生第一張活動圖片，可以先修改其他內容。</Alert>}
    {!hasTheme && <Muted>{MISSING_THEME_MESSAGE}</Muted>}
    {notice && <Muted>{notice}</Muted>}
    {error && <Alert tone="warn">{error}</Alert>}
    {choices.length > 0 && <>
      <Muted>{campaignId ? "請確認圖片符合主題且沒有文字或商標。選用後立即替換活動圖片，並刪除其他候選圖片。"
        : "請確認圖片符合主題且沒有文字或商標。建立草稿時才會儲存，並刪除沒有選用的圖片；都沒選用時會全部保留。"}</Muted>
      {selectedIndex >= 0 && <Alert tone="ok">已選用第 {selectedIndex + 1} 張，建立草稿後生效。</Alert>}
      <Row>{choices.map((choice, index) => <Stack key={choice.id} gap={8}>
        <ImagePreview src={choice.url} shape="candidate" caption={`第 ${index + 1} 張｜${imageCompositions[index].label}`} />
        <Muted>{choice.source}</Muted>
        {choice.warning && <Alert tone="warn">{choice.warning}</Alert>}
        <Button disabled={busy || index === selectedIndex} onClick={() => select(choice)}>選用第 {index + 1} 張</Button>
      </Stack>)}</Row>
    </>}
  </Stack>;
}
