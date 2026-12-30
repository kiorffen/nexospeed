import type { ThemeId } from "./types";

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  isDark: boolean;
  note: string;
  swatchTile: string;
  swatchAccent: string;
  vars: Record<string, string>;
}

/**
 * 1:1 复用 NexoGrip (d2598b66) 4 套哑光低饱和色板
 */
export const THEMES: ThemeSpec[] = [
  {
    id: "slate-teal",
    name: "石板青",
    isDark: true,
    note: "冷峻克制工业哑光",
    swatchTile: "#1a1f24",
    swatchAccent: "#5ea6a0",
    vars: {
      "--bg": "#14181d",
      "--sidebar": "#181d23",
      "--surface": "#1c2229",
      "--card": "#20272f",
      "--card-hover": "#262f39",
      "--border": "#2d353e",
      "--fg": "#e6eaee",
      "--fg-muted": "#8e9aa7",
      "--fg-subtle": "#64707d",
      "--accent": "#5ea6a0",
      "--accent-fg": "#0f1717",
      "--ul": "#8e9aa7",
      "--ok": "#63a682",
      "--warn": "#c99a54",
      "--err": "#c86d6d",
      "--track": "rgba(142, 154, 167, 0.16)",
      "--scroll-thumb": "rgba(142, 154, 167, 0.28)",
      "--logo-tile": "#1a1f24",
      "--logo-border": "#2d353e",
      "--logo-primary": "#e6eaee",
      "--logo-accent": "#5ea6a0",
      "--logo-muted": "#5e6a77",
    },
  },
  {
    id: "sage-charcoal",
    name: "炭墨松绿",
    isDark: true,
    note: "低饱和松绿，呼应 NexoTerm",
    swatchTile: "#181c1a",
    swatchAccent: "#6fa882",
    vars: {
      "--bg": "#131715",
      "--sidebar": "#171c19",
      "--surface": "#1b211e",
      "--card": "#1f2622",
      "--card-hover": "#252e29",
      "--border": "#2c3530",
      "--fg": "#e4e9e6",
      "--fg-muted": "#8d9c92",
      "--fg-subtle": "#606e65",
      "--accent": "#6fa882",
      "--accent-fg": "#0f1712",
      "--ul": "#8d9c92",
      "--ok": "#6fa882",
      "--warn": "#c69e57",
      "--err": "#c76e6a",
      "--track": "rgba(141, 156, 146, 0.16)",
      "--scroll-thumb": "rgba(141, 156, 146, 0.28)",
      "--logo-tile": "#181c1a",
      "--logo-border": "#2c332f",
      "--logo-primary": "#e4e8e5",
      "--logo-accent": "#6fa882",
      "--logo-muted": "#5f6b63",
    },
  },
  {
    id: "warm-clay",
    name: "暖陶灰黑",
    isDark: true,
    note: "哑光黑胶人文暖灰",
    swatchTile: "#1d1b19",
    swatchAccent: "#c97b5d",
    vars: {
      "--bg": "#161412",
      "--sidebar": "#1b1816",
      "--surface": "#1f1c19",
      "--card": "#24211d",
      "--card-hover": "#2b2722",
      "--border": "#34302c",
      "--fg": "#ece8e2",
      "--fg-muted": "#9c938a",
      "--fg-subtle": "#70685f",
      "--accent": "#c97b5d",
      "--accent-fg": "#1a110e",
      "--ul": "#7aa27e",
      "--ok": "#7aa27e",
      "--warn": "#cfa059",
      "--err": "#cd6d68",
      "--track": "rgba(156, 147, 138, 0.16)",
      "--scroll-thumb": "rgba(156, 147, 138, 0.28)",
      "--logo-tile": "#1d1b19",
      "--logo-border": "#34302c",
      "--logo-primary": "#ece8e2",
      "--logo-accent": "#c97b5d",
      "--logo-muted": "#6e655e",
    },
  },
  {
    id: "mono-paper",
    name: "浅岩极简",
    isDark: false,
    note: "纸感哑光浅色工作台",
    swatchTile: "#f1f0ec",
    swatchAccent: "#3e7c78",
    vars: {
      "--bg": "#f5f4f0",
      "--sidebar": "#eceae4",
      "--surface": "#efede8",
      "--card": "#ffffff",
      "--card-hover": "#f0eee9",
      "--border": "#d6d3cb",
      "--fg": "#1f2328",
      "--fg-muted": "#5c636a",
      "--fg-subtle": "#868c92",
      "--accent": "#3e7c78",
      "--accent-fg": "#f7fbfa",
      "--ul": "#5c636a",
      "--ok": "#3c7e5d",
      "--warn": "#a67428",
      "--err": "#b04848",
      "--track": "rgba(92, 99, 106, 0.15)",
      "--scroll-thumb": "rgba(92, 99, 106, 0.28)",
      "--logo-tile": "#f1f0ec",
      "--logo-border": "#d6d3cb",
      "--logo-primary": "#1f2328",
      "--logo-accent": "#3e7c78",
      "--logo-muted": "#9ca0a4",
    },
  },
];

export function applyTheme(themeId: ThemeId) {
  const spec = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const root = document.documentElement;
  Object.entries(spec.vars).forEach(([k, v]) => {
    root.style.setProperty(k, v);
  });
  root.dataset.theme = spec.id;
  root.style.colorScheme = spec.isDark ? "dark" : "light";
}
