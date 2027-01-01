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

export const GENERATION_LIMIT = 3;
export interface ImageGeneration {
  count: number;
  notice: string;
  source: string | null;
  choices: { id: string; url: string; source: string }[];
}
