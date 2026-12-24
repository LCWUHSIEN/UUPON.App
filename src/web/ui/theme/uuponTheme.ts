import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

/*
 * UUPON 主題的原始檔。改完要執行 npm run theme:build，重新產生同資料夾的 uupon.* 檔案，並一起提交。
 * 只做淺色，所以每個顏色的淺色、深色值相同。
 */
const same = (color: string): [string, string] => [color, color];

// 配色取自 UUPON 商標。會員端用綠（ADR 0022），管理端只用金（ADR 0012）。
// 兩端共用的 token 是管理端的值；會員端不同的部分放在 --uupon-member-*，由 ui.css 換上。
const ink = "#1f1d1a"; // 主要文字；在金色上的對比 8.5:1
const green = "#3a7726"; // 會員端主色與點數數字：商標綠加深，配白字 5.5:1，在頁面底色上 5.1:1
const gold = "#ebad3a"; // 商標金：管理端主色。只當底色或裝飾，不當文字顏色

export const uuponTheme = defineTheme({
  name: "uupon",
  extends: neutralTheme,
  typography: {
    scale: { base: 16, ratio: 1.125 },
    body: { family: "system-ui", fallbacks: "-apple-system, 'Noto Sans TC', 'PingFang TC', sans-serif" },
    heading: { family: "system-ui", fallbacks: "-apple-system, 'Noto Sans TC', 'PingFang TC', sans-serif" },
  },
  tokens: {
    "--color-accent": same(green),
    "--color-on-accent": same("#ffffff"),
    "--color-accent-muted": same("#e0f1d8"),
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
    // 任務性質標籤：品牌問卷用淡金，指定消費用淡紅
    "--color-background-yellow": same("#fdf0cf"),
    "--color-text-yellow": same("#7a4b00"),
    "--color-background-red": same("#fbe1df"),
    "--color-text-red": same("#8f1a16"),
    "--focus-outline-color": ink,
    "--size-element-sm": "32px",
    "--size-element-md": "40px",
    "--size-element-lg": "48px",
  },
  localTokens: {
    // 點數與價格數字
    "--uupon-color-points": same(green),
    // 會員端最上方的展示列：不屬於 App 畫面，用中性灰
    "--uupon-color-header": same("#ececec"),
    "--uupon-color-gold": same(gold),
    "--uupon-color-gold-muted": same("#fdf0cf"),
    // 會員端：極淡綠的頁面底、白色卡片、深綠字
    "--uupon-member-background": same("#f6f8f3"),
    "--uupon-member-text": same("#17301f"),
    "--uupon-member-text-secondary": same("#54645a"),
    "--uupon-member-border": same("#e0e8dc"),
    "--uupon-member-border-control": same("#738578"),
    // 任務性質標籤：品牌問卷用淡綠，指定消費用淡桃紅
    "--uupon-member-survey": same("#e0f1d8"),
    "--uupon-member-survey-text": same("#2f641e"),
    "--uupon-member-purchase": same("#fbe3ee"),
    "--uupon-member-purchase-text": same("#8d1d57"),
    // 商標的五個顏色，只用在管理端上緣的色條
    "--uupon-brand-red": same("#d22d27"),
    "--uupon-brand-blue": same("#469ce3"),
    "--uupon-brand-green": same("#63ac48"),
    "--uupon-brand-pink": same("#cd2c7c"),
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
