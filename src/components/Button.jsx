import { ActivityIndicator, Pressable, Text } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Button({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  style,
  accessibilityLabel,
}) {
  const { colors, radius, spacing } = useTheme();
  const unavailable = disabled || loading;
  const isPrimary = variant === "primary";
  const isDanger = variant === "danger";
  const backgroundColor = isPrimary ? colors.primary : isDanger ? colors.danger : colors.surface;
  const foreground = isPrimary || isDanger ? "#FFFFFF" : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radius.md,
          borderWidth: isPrimary || isDanger ? 0 : 1,
          borderColor: colors.border,
          backgroundColor,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          opacity: unavailable ? 0.55 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading && <ActivityIndicator size="small" color={foreground} />}
      <Text style={{ color: foreground, fontSize: 15, fontWeight: "700" }}>
        {loading ? "Please wait..." : title}
      </Text>
    </Pressable>
  );
}
