import { MAX_IMAGE_BYTES } from "../../shared/images";

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * 上傳前在瀏覽器把圖片縮小到長邊 maxEdge 以內，並轉成 WebP。
 * 不能產生 WebP 的瀏覽器（Safari）改用 JPG；商標可能有透明背景，改用 PNG。
 */
export async function prepareImage(file: File, { maxEdge, transparent }: { maxEdge: number; transparent: boolean }): Promise<Blob> {
  let source: ImageBitmap;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("讀不到這張圖片，請改用 JPG、PNG 或 WebP。");
  }
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    let blob = await encode(canvas, "image/webp", quality);
    if (blob?.type !== "image/webp") blob = await encode(canvas, transparent ? "image/png" : "image/jpeg", quality);
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob;
  }
  throw new Error("這張圖片縮小後仍超過 1 MB，請換一張。");
}
