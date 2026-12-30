import LineIcon from "./LineIcon";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { useTheme } from "../constants/styles";

export default function AppButton({
  title,
  icon,
  accessibilityLabel,
  variant = "primary",
  href,
  onPress,
  loading = false,
  disabled = false,
  fullWidth = false,
  compact = false,
  accessibilityState,
}) {
  const { colors, styles } = useTheme();
  const router = useRouter();

  const variants = {
    danger: {
      backgroundColor: colors.error,
      borderColor: colors.error,
      textColor: colors.white,
    },
    warning: {
      backgroundColor: colors.white,
      borderColor: "#F1C7C2",
      textColor: colors.error,
    },
    link: {
      backgroundColor: "transparent",
      borderColor: "transparent",
      textColor: colors.primary,
    },
    primary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
      textColor: colors.onPrimary,
    },

    outline: {
      backgroundColor: colors.white,
      borderColor: colors.border,
      textColor: colors.primary,
    },

    info: {
      backgroundColor: colors.paleBlue,
      borderColor: colors.border,
      textColor: colors.primary,
    },

    secondary: {
      backgroundColor: colors.white,
      borderColor: colors.border,
      textColor: colors.primary,
    },
  };

  const selected = variants[variant] || variants.primary;
  const unavailable = disabled || loading;

  function handlePress() {
    if (unavailable) return;

    Haptics.selectionAsync().catch(() => {});
    if (href) {
      router.push(href);
    } else if (onPress) {
      onPress();
    }
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={unavailable}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{
        disabled: unavailable,
        busy: loading,
        ...accessibilityState,
      }}
      style={({ pressed }) => [
        styles.button,
        compact && {
          paddingHorizontal: 9,
          paddingVertical: 6,
          minHeight: 38,
          borderRadius: 9,
        },
        {
          ...(fullWidth ? { alignSelf: "stretch", width: "100%" } : {}),
          flexDirection: "row",
          gap: 8,
          backgroundColor: selected.backgroundColor,
          borderColor: selected.borderColor,
          opacity: unavailable ? 0.55 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      {icon && !loading && <LineIcon name={icon} size={20} color={selected.textColor} />}
      {loading && <ActivityIndicator size="small" color={selected.textColor} />}

      <Text
        style={[
          styles.buttonText,
          compact && { fontSize: 12 },
          { color: selected.textColor, flexShrink: 1, textAlign: "center" },
        ]}
      >
        {loading ? "Please wait…" : title}
      </Text>
    </Pressable>
  );
}
