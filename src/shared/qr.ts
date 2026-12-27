/**
 * 票券編號的 QR code。編號固定是 36 個字的 UUID，所以只支援一種規格：版本 3（29×29）、容錯等級 M、位元組模式，
 * 最多 42 個字；遮罩固定用 0 號。不需要另外安裝套件。
 */
const SIZE = 29;
const DATA_BYTES = 44;
const ECC_BYTES = 26;
export const QR_MAX_BYTES = 42;
/** 容錯等級 M、遮罩 0 的格式資訊（含 BCH 檢查碼） */
const FORMAT = 0b101010000010010;

/** GF(256) 乘法，QR code 的多項式是 0x11d */
function multiply(a: number, b: number): number {
  let result = 0;
  for (let x = a, y = b; y > 0; y >>= 1) {
    if (y & 1) result ^= x;
    x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
  }
  return result;
}

function errorCorrection(data: number[]): number[] {
  let generator = [1];
  for (let i = 0, root = 1; i < ECC_BYTES; i++, root = multiply(root, 2)) {
    const next = [...generator, 0];
    generator.forEach((g, j) => { next[j + 1] ^= multiply(g, root); });
    generator = next;
  }
  const rest = [...data, ...Array<number>(ECC_BYTES).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = rest[i];
    generator.forEach((g, j) => { rest[i + j] ^= multiply(g, factor); });
  }
  return rest.slice(data.length);
}

/** 每一格是不是深色，由上而下、由左而右 */
export function qrModules(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length === 0 || bytes.length > QR_MAX_BYTES) throw new Error(`QR code 的內容要在 1 到 ${QR_MAX_BYTES} 個位元組之間`);
  // 模式（0100）、長度與內容，後面的 4 個 0 是結束記號，再用 EC、11 補滿
  const hex = `4${bytes.length.toString(16).padStart(2, "0")}${bytes.map((b) => b.toString(16).padStart(2, "0")).join("")}0`;
  const data = hex.match(/../g)!.map((pair) => parseInt(pair, 16));
  for (let i = 0; data.length < DATA_BYTES; i++) data.push(i % 2 ? 0x11 : 0xec);
  const bits = [...data, ...errorCorrection(data)].flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));

  const grid: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array<boolean | null>(SIZE).fill(null));
  const set = (row: number, col: number, dark: boolean) => { if (grid[row]?.[col] !== undefined) grid[row][col] = dark; };
  // 三個角的定位圖案，外圍留一格白
  for (const [top, left] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      set(top + r, left + c, ring !== 2 && ring !== 4);
    }
  }
  // 右下的校正圖案
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(22 + r, 22 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < SIZE - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // 格式資訊放兩份
  for (let i = 0; i < 15; i++) {
    const dark = ((FORMAT >> i) & 1) === 1;
    set(i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i, 8, dark);
    set(8, i < 8 ? SIZE - 1 - i : i === 8 ? 7 : 14 - i, dark);
  }
  set(SIZE - 8, 8, true);

  // 資料由右下角開始，每兩欄一組、上下來回填入
  let next = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < SIZE; i++) {
      const row = up ? SIZE - 1 - i : i;
      for (const col of [right, right - 1]) {
        if (grid[row][col] === null) grid[row][col] = (bits[next++] === 1) !== ((row + col) % 2 === 0);
      }
    }
  }
  return grid as boolean[][];
}
