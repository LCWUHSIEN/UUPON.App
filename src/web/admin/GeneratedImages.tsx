import { useEffect, useRef, useState } from "react";
import { GENERATION_LIMIT, imageTheme, MISSING_THEME_MESSAGE } from "../../shared/images";
import { api, type CampaignDetail } from "../api";
import { Alert, Button, ImagePreview, Muted, Row, Stack } from "../ui";

/** 依品牌資料、活動名稱與文案產生候選圖片。有未儲存的內容時先儲存；新活動先建立草稿，換到活動頁後再接著產生（autoStart）。 */
export function GeneratedImages({ detail, draft, dirty, save, autoStart, onAutoStart, onChange }: {
  detail: CampaignDetail | null;
  draft: { name: string; copy: string };
  dirty: boolean;
  /** 儲存成功時回傳最新的活動；失敗，或建立草稿後換頁時回傳 null */
  save: () => Promise<CampaignDetail | null>;
  autoStart: boolean;
  onAutoStart: () => void;
  onChange: (next: CampaignDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { count, choices, notice } = detail?.generation ?? { count: 0, choices: [], notice: "" };
  const hasTheme = imageTheme(draft) !== "";

  async function request(imageId?: string) {
    setBusy(true);
    setError("");
    try {
      const saved = detail && !dirty ? detail : await save();
      if (!saved) return;
      const path = `/admin/campaigns/${saved.campaign.id}/images`;
      onChange(await api<CampaignDetail>(imageId ? path + "/select" : path, {
        method: "POST", body: imageId ? { imageId } : { count: saved.generation.count },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "無法更新圖片");
    } finally {
      setBusy(false);
    }
  }

  // 只接續一次：先清除標記再產生，重新整理不會重複使用額度
  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    onAutoStart();
    void request();
  });

  const action = !detail ? "建立草稿並產生圖片" : dirty ? "儲存並產生圖片" : "產生圖片";
  return <Stack gap={8}>
    <Row>
      <Button disabled={busy || !hasTheme || count >= GENERATION_LIMIT} onClick={() => request()}>
        {busy ? "處理中…" : action}
      </Button>
      <Muted>已產生 {count}／{GENERATION_LIMIT} 張。每張 AI 圖片都會使用額度。</Muted>
    </Row>
    {!hasTheme && <Muted>{MISSING_THEME_MESSAGE}</Muted>}
    {notice && <Muted>{notice}</Muted>}
    {error && <Alert tone="warn">{error}</Alert>}
    {choices.length > 0 && <>
      <Muted>請確認圖片符合主題且沒有文字或商標。選用後立即替換活動圖片，並刪除其他候選圖片。</Muted>
      <Row>{choices.map((choice, index) => <Stack key={choice.id} gap={8}>
        <ImagePreview src={choice.url} shape="candidate" caption={`第 ${index + 1} 張`} />
        <Muted>{choice.source}</Muted>
        <Button disabled={busy} onClick={() => request(choice.id)}>{dirty ? "儲存並選用" : "選用"}第 {index + 1} 張</Button>
      </Stack>)}</Row>
    </>}
  </Stack>;
}
