import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

/*
 * UUPON 主題的原始檔。改完要執行 npm run theme:build，重新產生同資料夾的 uupon.* 檔案，並一起提交。
 * 只做淺色，所以每個顏色的淺色、深色值相同。
 */
const same = (color: string): [string, string] => [color, color];

const ink = "#1f1d1a"; // 主要文字；在主色橘上的對比 7.8:1（白字只有 2.16:1）
const orange = "#ff9800"; // 主色：只當底色或圖示，不當文字、邊線或焦點框的顏色

export const uuponTheme = defineTheme({
  name: "uupon",
  extends: neutralTheme,
  typography: {
    scale: { base: 16, ratio: 1.125 },
    body: { family: "system-ui", fallbacks: "-apple-system, 'Noto Sans TC', 'PingFang TC', sans-serif" },
    heading: { family: "system-ui", fallbacks: "-apple-system, 'Noto Sans TC', 'PingFang TC', sans-serif" },
  },
  tokens: {
    "--color-accent": same(orange),
    "--color-on-accent": same(ink),
    "--color-accent-muted": same("#fff0d9"),
    "--color-icon-accent": same(ink),
    "--color-text-accent": same(ink),
    "--color-text-primary": same(ink),
    "--color-text-secondary": same("#656565"),
    "--color-background-body": same("#fdfbf7"),
    "--color-background-surface": same("#ffffff"),
    "--color-background-card": same("#ffffff"),
    "--color-border": same("#e2ded6"),
    // 輸入框與勾選框的邊線：與白底的對比要有 3:1
    "--color-border-control": same("#857f75"),
    "--focus-outline-color": ink,
    "--size-element-sm": "32px",
    "--size-element-md": "40px",
    "--size-element-lg": "48px",
  },
  localTokens: {
    // 點數與價格數字。只放在白底或頁面底色上；在頁首淡黃上只有 3.71:1
    "--uupon-color-points": same("#e60012"),
    "--uupon-color-header": same("#f9e193"),
  },
  adaptations: {
    rules: [
      {
        // 觸控尺寸依指標精細度判斷，不依螢幕寬度
        when: { pointer: "coarse" },
        value: { tokens: { "--size-element-sm": "44px", "--size-element-md": "44px", "--size-element-lg": "48px" } },
      },
    ],
  },
});
