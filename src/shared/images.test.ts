import { describe, expect, it } from "vitest";
import { detectImageType, MAX_IMAGE_BYTES } from "./images";
import { imageUploadSchema } from "./schemas";

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const webp = [...Buffer.from("RIFF"), 1, 2, 3, 4, ...Buffer.from("WEBPVP8 ")];

describe("圖片格式", () => {
  it.each([
    ["image/png", png],
    ["image/jpeg", jpeg],
    ["image/webp", webp],
  ])("依檔案內容認出 %s", (type, bytes) => {
    expect(detectImageType(new Uint8Array(bytes))).toBe(type);
  });

  it.each([
    ["SVG（可以夾帶程式碼）", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>")],
    ["GIF", Buffer.from("GIF89a000000")],
    ["RIFF 但不是 WebP", Buffer.from("RIFF0000WAVEfmt ")],
    ["空檔案", Buffer.alloc(0)],
    ["只有前幾個位元組", Buffer.from([0x89, 0x50])],
  ])("不接受 %s", (_, bytes) => {
    expect(detectImageType(new Uint8Array(bytes))).toBeNull();
    expect(imageUploadSchema.safeParse(new Uint8Array(bytes)).success).toBe(false);
  });

  it("剛好到大小上限可以上傳，超過就不行", () => {
    const sized = (size: number) => { const b = new Uint8Array(size); b.set(png); return b; };
    expect(imageUploadSchema.safeParse(sized(MAX_IMAGE_BYTES)).success).toBe(true);
    expect(imageUploadSchema.safeParse(sized(MAX_IMAGE_BYTES + 1)).success).toBe(false);
  });
});
