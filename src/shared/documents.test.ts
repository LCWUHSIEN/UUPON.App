import { describe, expect, it } from "vitest";
import { readDocument } from "./documents";

const bytes = (text: string) => new TextEncoder().encode(text);
describe("上傳文件的格式", () => {
  it("看內容判斷 PDF 與圖片", () => {
    expect(readDocument("企劃.pdf", bytes("%PDF-1.7"))).toEqual({ kind: "media", mimeType: "application/pdf" });
    expect(readDocument("a.txt", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ kind: "media", mimeType: "image/jpeg" });
  });
  it("記事本支援 UTF-8、UTF-16 與 Big5", () => {
    expect(readDocument("a.txt", bytes("\uFEFF活動"))).toEqual({ kind: "text", text: "活動" });
    expect(readDocument("a.txt", new Uint8Array([0xff, 0xfe, 0x3b, 0x6d]))).toEqual({ kind: "text", text: "活" });
    expect(readDocument("a.txt", new Uint8Array([0xa4, 0xa4, 0xa4, 0xe5]))).toEqual({ kind: "text", text: "中文" });
  });
  it("不支援的格式說明怎麼處理", () => {
    expect(readDocument("企劃.docx", bytes("PK\u0003\u0004"))).toEqual({ kind: "rejected", message: "「企劃.docx」是 Word 或 Excel 檔，目前還不支援，請另存成 PDF 再上傳。" });
    expect(readDocument("a.bin", new Uint8Array([0, 1, 2]))).toMatchObject({ kind: "rejected" });
    expect(readDocument("a.txt", new Uint8Array())).toMatchObject({ kind: "rejected", message: "「a.txt」沒有內容。" });
  });
});
