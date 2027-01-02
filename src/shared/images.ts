/** 上傳圖片的大小上限（位元組）。管理端會先縮小再上傳，正常不會碰到。 */
export const MAX_IMAGE_BYTES = 1_000_000;

/** 生成圖由伺服器接收。1024 × 640 的 8 位元 RGBA 像素約 2.62 MB，另留編碼空間。 */
export const MAX_GENERATED_IMAGE_BYTES = 4_000_000;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((b, i) => bytes[offset + i] === b);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

export type ImageType = "image/png" | "image/jpeg" | "image/webp";

/** 看檔案內容判斷格式，不相信副檔名或瀏覽器給的類型。不接受 SVG，因為它可以夾帶程式碼。 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  return null;
}

export function selectCampaignImage(photo: string | null, brandPhoto: string | null, illustration?: string) {
  return photo ?? brandPhoto ?? illustration;
}

/** 產生圖片用的主題：活動名稱加文案。兩者都空白時是空字串，不能產生圖片。 */
export const imageTheme = ({ name, copy }: { name: string; copy: string }) => [name.trim(), copy.trim()].filter(Boolean).join(" ");
export const MISSING_THEME_MESSAGE = "請先填寫活動名稱或活動文案，才能產生圖片。";

/** 每張候選圖片依序用不同構圖，才有得挑。framing 是給圖片模型的英文說明。 */
export const imageCompositions = [
  { label: "近景", framing: "Close view: one product, or a small group of the tools of the service, large and sharp in the right foreground; everything behind is softly blurred." },
  { label: "完整場景", framing: "Wide view: the whole main object in its natural setting on the right, with one or two related objects beside it." },
  { label: "簡潔", framing: "Minimal view: a single related object on a plain surface on the right, against an empty softly lit wall, with a lot of empty space on the left." },
] as const;
export const GENERATION_LIMIT = imageCompositions.length;
/** 自動檢查發現畫錯時，最多重畫 2 次，連同第一次共 3 次 */
export const MAX_DRAWS = 3;
export const UNCHECKED_IMAGE = "沒有完成自動檢查，選用前請放大確認。";
/** 候選圖片的提示：最多列 3 個問題；沒有問題時是 null */
export const imageWarning = (problems: string[]) =>
  problems.length ? `可能有問題：${problems.slice(0, 3).map((p) => p.trim().replace(/。$/, "").slice(0, 60)).join("；")}` : null;
export interface ImageGeneration {
  count: number;
  notice: string;
  source: string | null;
  /** warning：自動檢查的提示；合格，或使用模擬 AI 時是 null */
  choices: { id: string; url: string; source: string; warning: string | null }[];
}
