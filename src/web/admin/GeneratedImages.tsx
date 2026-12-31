import { useState } from "react";
import { GENERATION_LIMIT } from "../../shared/images";
import { api, type CampaignDetail } from "../api";
import { Alert, Button, ImagePreview, Muted, Row, Stack } from "../ui";

export function GeneratedImages({ detail, dirty, onChange }: {
  detail: CampaignDetail; dirty: boolean; onChange: (next: CampaignDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { count, choices, notice } = detail.generation;
  async function request(imageId?: string) {
    setBusy(true);
    setError("");
    try {
      const path = `/admin/campaigns/${detail.campaign.id}/images`;
      onChange(await api<CampaignDetail>(imageId ? path + "/select" : path, {
        method: "POST", body: imageId ? { imageId } : { count },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "無法更新圖片");
    } finally {
      setBusy(false);
    }
  }

  return <Stack gap={8}>
    <Row>
      <Button disabled={dirty || busy || count >= GENERATION_LIMIT} onClick={() => request()}>
        {busy ? "處理中…" : "產生圖片"}
      </Button>
      <Muted>已產生 {count}／{GENERATION_LIMIT} 張。每張 AI 圖片都會使用額度。</Muted>
    </Row>
    <Muted>{dirty ? "請先儲存修改，再產生或選用圖片。" : notice}</Muted>
    {error && <Alert tone="warn">{error}</Alert>}
    {choices.length > 0 && <>
      <Muted>請確認圖片符合主題且沒有文字或商標。選用後立即替換活動圖片，並刪除其他候選圖片。</Muted>
      <Row>{choices.map((choice, index) => <Stack key={choice.id} gap={8}>
        <ImagePreview src={choice.url} shape="candidate" caption={`第 ${index + 1} 張`} />
        <Muted>{choice.source}</Muted>
        <Button disabled={busy || dirty} onClick={() => request(choice.id)}>選用第 {index + 1} 張</Button>
      </Stack>)}</Row>
    </>}
  </Stack>;
}
