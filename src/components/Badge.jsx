import { Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Badge({ label, tone = "neutral" }) {
  const { colors, radius, spacing } = useTheme();
  const tones = {
    success: [colors.successSoft, colors.success],
    danger: [colors.dangerSoft, colors.danger],
    warning: [colors.warningSoft, colors.warning],
    neutral: [colors.input, colors.textSecondary],
  };
  const [backgroundColor, color] = tones[tone] || tones.neutral;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        borderRadius: radius.pill,
        backgroundColor,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
      }}
    >
      <Text style={{ color, fontSize: 12, fontWeight: "800" }}>{label}</Text>
    </View>
  );
}
