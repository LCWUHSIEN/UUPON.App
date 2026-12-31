import { useState } from "react";
import { Alert, Button, Heading, ImageFileButton, ImagePreview, Muted, Row, Stack } from "../ui";
import { prepareImage } from "./prepareImage";

export type SlotName = "logo" | "photo";
/** 還沒儲存的圖片變更：新的圖片，或 null 表示移除 */
export type ImageChanges = Partial<Record<SlotName, { blob: Blob; url: string } | null>>;

interface Slot {
  name: SlotName;
  label: string;
  hint: string;
  maxEdge: number;
  transparent: boolean;
  emptyHint?: string;
  previews: { shape: "logo" | "tile" | "card-narrow" | "card-wide"; caption: string }[];
}

/** 品牌與產品各有哪些圖片，以及會員在哪裡看到 */
export const imageSlots: Record<"brands" | "products", Slot[]> = {
  brands: [
    {
      name: "logo", label: "商標", hint: "顯示在商城商品卡。建議用方形圖片，會裁成圓形。", maxEdge: 256, transparent: true,
      previews: [{ shape: "logo", caption: "商標" }],
    },
    {
      name: "photo", label: "活動圖", hint: "顯示在首頁、活動與 U 問卷的任務圖卡。建議用橫式圖片，主體放在右半邊；手機上左側會淡出。", maxEdge: 1280, transparent: false,
      previews: [{ shape: "card-narrow", caption: "手機" }, { shape: "card-wide", caption: "電腦" }],
    },
  ],
  products: [
    {
      name: "photo", label: "商品圖", hint: "顯示在商城商品卡。建議用方形圖片，主體置中。", maxEdge: 800, transparent: false,
      previews: [{ shape: "tile", caption: "商品卡" }],
    },
  ],
};

export const campaignSlots: Slot[] = [{
  ...imageSlots.brands[1], label: "活動圖片", emptyHint: "尚未上傳，會員端沿用品牌活動圖或示意圖。",
  hint: "只用於這個活動。建議上傳橫式圖片，主體放在右半邊。",
}];

export function encodePhoto(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("讀取活動圖片失敗"));
    reader.readAsDataURL(blob);
  });
}

function ImageField({ slot, savedUrl, change, onChange }: {
  slot: Slot;
  savedUrl: string | null;
  change: ImageChanges[SlotName];
  onChange: (change: ImageChanges[SlotName]) => void;
}) {
  const [error, setError] = useState("");
  const src = change === undefined ? savedUrl : change?.url ?? null;
  const pick = async (file: File) => {
    setError("");
    try {
      const blob = await prepareImage(file, slot);
      onChange({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Stack gap={8}>
      <Heading level={3}>{slot.label}</Heading>
      <Muted>{slot.hint}</Muted>
      {src
        ? <Row>{slot.previews.map((p) => <ImagePreview key={p.shape} src={src} {...p} />)}</Row>
        : <Muted>{slot.emptyHint ?? "尚未上傳，會員端顯示示意圖。"}</Muted>}
      {error && <Alert tone="danger">{error}</Alert>}
      <Row>
        <ImageFileButton label={`${src ? "更換" : "上傳"}${slot.label}`} onPick={(file) => void pick(file)} />
        {src && <Button onClick={() => onChange(savedUrl ? null : undefined)}>移除{slot.label}</Button>}
        {change !== undefined && <Muted>儲存後生效</Muted>}
      </Row>
    </Stack>
  );
}

export function ImageFields({ slots, item, changes, onChange }: {
  slots: Slot[];
  item: Record<string, unknown>;
  changes: ImageChanges;
  onChange: (changes: ImageChanges) => void;
}) {
  return slots.map((slot) => (
    <ImageField key={slot.name} slot={slot} savedUrl={(item[`${slot.name}Url`] as string | null | undefined) ?? null}
      change={changes[slot.name]} onChange={(change) => onChange({ ...changes, [slot.name]: change })} />
  ));
}
