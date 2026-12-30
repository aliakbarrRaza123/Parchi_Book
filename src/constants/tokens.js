export const colors = {
  primary: "#0F5132",
  onPrimary: "#FFFFFF",
  primaryContainer: "#198754",
  primaryTint: "#E8F5ED",
  onPrimaryTint: "#0F5132",
  secondary: "#466460",
  secondaryContainer: "#C5E6E1",
  accent: "#B45309",
  accentContainer: "#FEF3C7",
  onAccentContainer: "#78350F",
  success: "#15803D",
  successContainer: "#DCFCE7",
  onSuccessContainer: "#14532D",
  error: "#B42318",
  errorContainer: "#FEE5E2",
  onErrorContainer: "#93000A",
  background: "#F8F7F4",
  surface: "#F8F7F4",
  surfaceLowest: "#FFFFFF",
  surfaceLow: "#F1F5F9",
  surfaceContainer: "#EBEFEA",
  surfaceHigh: "#E5E9E7",
  onSurface: "#111827",
  onSurfaceVariant: "#6B7280",
  outline: "#6E7977",
  outlineVariant: "#E6E4DF",
  overlay: "rgba(24,28,28,0.4)",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  section: 32,
  pageMargin: 16,
};
export const radius = {
  sm: 8,
  default: 10,
  md: 10,
  lg: 10,
  xl: 24,
  full: 9999,
};
export const layout = { maxWidth: 640, sheetMaxWidth: 480 };
export const fonts = {
  heading: "DMSans_600SemiBold",
  bold: "DMSans_700Bold",
  body: "HankenGrotesk_400Regular",
  medium: "HankenGrotesk_500Medium",
  mono: "DMMono_400Regular",
  monoMedium: "DMMono_500Medium",
};

// Each loaded font already includes its weight.
function type(fontFamily, fontSize, lineHeight) {
  return { fontFamily, fontSize, lineHeight, fontVariant: ["tabular-nums"] };
}

export const typography = {
  displayLgMobile: { ...type(fonts.bold, 32, 38), letterSpacing: -0.5 },
  headlineMd: type(fonts.heading, 20, 26),
  titleMd: type(fonts.heading, 16, 22),
  bodyLg: type(fonts.body, 16, 24),
  bodyMd: type(fonts.body, 14, 20),
  labelLg: type(fonts.heading, 14, 20),
  labelSm: type(fonts.medium, 12, 16),
  monoMd: type(fonts.monoMedium, 13, 18),
  monoSm: type(fonts.mono, 12, 16),
};

export const shadows = {
  card: {
    shadowColor: colors.onSurface,
    shadowOpacity: 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
};
