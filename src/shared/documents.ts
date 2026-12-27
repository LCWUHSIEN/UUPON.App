import { detectImageType } from "./images";

/** 產生活動時可以上傳的文件（ADR 0028）。檔案只在產生時使用，不保存。 */
export const MAX_DOCUMENTS = 5;
export const MAX_DOCUMENTS_BYTES = 10_000_000;
/** 文字檔合計的字數上限 */
export const MAX_DOCUMENT_CHARS = 30_000;
export const documentAccept = ".txt,.md,.csv,.pdf,image/png,image/jpeg,image/webp";
export const documentFormats = "圖片（JPG、PNG、WebP）、PDF、記事本（.txt）、CSV";

/** 模擬 AI 只讀得到文字檔 */
export const textDocumentAccept = ".txt,.md,.csv";
export const textDocumentFormats = "記事本（.txt）、CSV";

export type DocumentContent =
  | { kind: "text"; text: string }
  | { kind: "media"; mimeType: string }
  | { kind: "rejected"; message: string };

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((b, i) => bytes[i] === b);

function decode(bytes: Uint8Array): string | null {
  const encodings = startsWith(bytes, [0xff, 0xfe]) ? ["utf-16le"] : startsWith(bytes, [0xfe, 0xff]) ? ["utf-16be"] : ["utf-8", "big5"];
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      // 有控制字元的不是文字檔
      // eslint-disable-next-line no-control-regex
      return /[\u0000-\u0008\u000e-\u001f]/.test(text) ? null : text;
    } catch { /* 換下一種編碼 */ }
  }
  return null;
}

/** 看檔案內容判斷格式，不相信副檔名 */
export function readDocument(name: string, bytes: Uint8Array): DocumentContent {
  const rejected = (reason: string): DocumentContent => ({ kind: "rejected", message: `「${name}」${reason}` });
  if (bytes.length === 0) return rejected("沒有內容。");
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { kind: "media", mimeType: "application/pdf" };
  const image = detectImageType(bytes);
  if (image) return { kind: "media", mimeType: image };
  if (/\.(docx?|xlsx?)$/i.test(name)) return rejected("是 Word 或 Excel 檔，目前還不支援，請另存成 PDF 再上傳。");
  const text = decode(bytes);
  if (text === null) return rejected(`的格式不支援，請改用${documentFormats}。`);
  return text.trim() === "" ? rejected("沒有內容。") : { kind: "text", text: text.trim() };
}
