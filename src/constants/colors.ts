export const LightColors = {
  primary: "#005157",
  secondary: "#885200",
  tertiary: "#6F3B16",
  surface: "#F7FAFA",
  white: "#FFFFFF",
  text: "#1F2937",
  textMuted: "#6B7280",
  border: "#D7E5E5",
} as const;

export type AppColors = {
  primary: string;
  secondary: string;
  tertiary: string;
  surface: string;
  white: string;
  text: string;
  textMuted: string;
  border: string;
};

export const DarkColors: AppColors = {
  primary: "#4DB8B0",
  secondary: "#F0B45C",
  tertiary: "#E3A06A",
  surface: "#0F1717",
  white: "#182222",
  text: "#EDF4F4",
  textMuted: "#9AB0B0",
  border: "#2A3A3A",
};

// Backward-compatible default (light). Prefer useTheme() in components.
export const Colors = LightColors;
