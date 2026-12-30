import { StyleSheet } from "react-native";
import {
  colors as palette,
  layout,
  fonts,
  spacing,
  radius,
  typography,
  shadows,
} from "./tokens";

const makeHeader = (colors) => ({
  headerStyle: {
    backgroundColor: colors.primary,
  },
  headerTintColor: colors.white,
  headerTitleStyle: {
    fontFamily: fonts.heading,
  },
  headerShadowVisible: false,
});

const makeStyles = (colors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      padding: spacing.lg,
      paddingBottom: spacing.section,
      gap: spacing.lg,
      width: "100%",
      maxWidth: layout.maxWidth,
      alignSelf: "center",
    },

    title: {
      ...typography.displayLgMobile,
      color: colors.text,
    },

    subtitle: {
      ...typography.bodyMd,
      color: colors.muted,
    },

    label: {
      ...typography.labelLg,
      color: colors.text,
    },

    name: {
      ...typography.headlineMd,
      color: colors.text,
    },

    card: {
      ...shadows.card,
      padding: 14,
      gap: 12,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
    },

    summary: {
      padding: spacing.lg,
      gap: 4,
      backgroundColor: colors.paleBlue,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },

    balance: {
      ...typography.displayLgMobile,
      color: colors.primary,
    },

    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    rowWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
    },

    sectionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },

    avatar: {
      width: 48,
      height: 48,
      borderRadius: radius.md,
      backgroundColor: colors.paleBlue,
      alignItems: "center",
      justifyContent: "center",
    },

    avatarText: {
      ...typography.headlineMd,
      color: colors.text,
    },

    divider: {
      height: 1,
      backgroundColor: colors.border,
    },

    input: {
      ...typography.bodyLg,
      minHeight: 48,
      textAlign: "auto",
      padding: 12,
      color: colors.text,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },

    searchBar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      backgroundColor: colors.white,
    },

    searchInput: {
      ...typography.bodyLg,
      borderWidth: 0,
      backgroundColor: "transparent",
      paddingHorizontal: 0,
      flex: 1,
      minWidth: 0,
      paddingVertical: 12,
      color: colors.text,
    },

    searchClear: {
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: 8,
    },

    searchClearText: {
      ...typography.labelLg,
      color: colors.primary,
    },

    button: {
      alignSelf: "flex-start",
      maxWidth: "100%",
      minHeight: 48,
      paddingVertical: 10,
      paddingHorizontal: 13,
      borderRadius: radius.default,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    buttonText: {
      ...typography.labelLg,
      textAlign: "center",
      flexShrink: 1,
    },

    error: {
      ...typography.bodyMd,
      color: colors.error,
    },
  });

// Keep old property names available until each screen has been migrated.
const colors = {
  ...palette,
  black: palette.onSurface,
  white: palette.surfaceLowest,
  border: palette.outlineVariant,
  paleBlue: palette.primaryTint,
  muted: palette.onSurfaceVariant,
  text: palette.onSurface,
  errorBg: palette.errorContainer,
  successBg: palette.successContainer,
};

const theme = {
  colors,
  typography,
  fonts,
  spacing,
  radius,
  layout,
  shadows,
  styles: makeStyles(colors),
  headerOptions: makeHeader(colors),
  dark: false,
};

export function useTheme() {
  return theme;
}
