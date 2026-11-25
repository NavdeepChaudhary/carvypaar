/** CarVypaar brand colours (the web frontend's dark theme, globals.css). */
export const colors = {
  bg: "#080d1c",
  surface: "#0f172c",
  surfaceAlt: "#18223c",
  border: "#243150",
  text: "#eef1f7",
  muted: "#96a0b6",
  accent: "#ffc107",
  accentDeep: "#e6a800",
  onAccent: "#0b1630",
  neon: "#60a5fa",
  success: "#34d399",
  danger: "#f87171",
  warning: "#f59e0b",
} as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const space = (n: number) => n * 4;
