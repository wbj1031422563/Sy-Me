/**
 * AGRI·VISTA 机汇数字展厅 设计令牌 —— 结构层（间距 / 字号 / 圆角 / 层级）。
 *
 * 与 page-themes.js 的颜色主题正交：颜色随主题切换，结构令牌恒定。
 * 新代码禁止手写 magic number，一律引用这里的变量；存量页面逐步收敛。
 *
 * 用法：<magic number> → var(--space-4) / var(--font-2) / var(--radius-2)
 */
import { createElement } from "react";

/* 间距阶梯：8px 基准，紧凑/标准密度由 --space-scale 缩放 */
export const SPACE_STEPS = [4, 8, 12, 16, 24, 32, 48, 64];/* 字号阶梯：12-40px，配 --font-line-*/
export const FONT_STEPS = {
  "font-0": { size: 12, lineHeight: 1.6 },
  "font-1": { size: 13, lineHeight: 1.6 },
  "font-2": { size: 14, lineHeight: 1.65 },
  "font-3": { size: 16, lineHeight: 1.6 },
  "font-4": { size: 20, lineHeight: 1.45 },
  "font-5": { size: 28, lineHeight: 1.3 },
  "font-6": { size: 40, lineHeight: 1.2 },
  "font-7": { size: 56, lineHeight: 1.1 },
};

/* 圆角：小元件 8 / 卡片 12 / 大面板 20，胶囊按钮固定 999 */
export const RADIUS_STEPS = { "radius-0": 8, "radius-1": 12, "radius-2": 20, capsule: 999 };

/* 阴影：两级 + 主题 glow 单独用 --page-glow */
export const ELEVATION = {
  "elev-1": "0 6px 18px rgba(0, 0, 0, 0.14)",
  "elev-2": "0 18px 44px rgba(0, 0, 0, 0.22)",
};

const CSS_TEXT = `
:root {
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 24px; --space-6: 32px; --space-7: 48px; --space-8: 64px;
  --space-scale: 1;
  --font-0: 12px; --font-1: 13px; --font-2: 14px; --font-3: 16px;
  --font-4: 20px; --font-5: 28px; --font-6: 40px; --font-7: 56px;
  --line-compact: 1.35; --line-normal: 1.6; --line-loose: 1.8;
  --radius-0: 8px; --radius-1: 12px; --radius-2: 20px; --radius-capsule: 999px;
  --elev-1: 0 6px 18px rgba(0, 0, 0, 0.14);
  --elev-2: 0 18px 44px rgba(0, 0, 0, 0.22);
  --dur-fast: 0.15s; --dur-base: 0.25s; --dur-slow: 0.4s;
  --ease-out: cubic-bezier(0.22, 0.61, 0.36, 1);
}
[data-page-density="compact"] {
  --space-scale: 0.85;
}
`;

export function DesignTokens() {
  return createElement("style", { dangerouslySetInnerHTML: { __html: CSS_TEXT } });
}
