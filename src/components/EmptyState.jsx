import { Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import Card from "./Card";

export default function EmptyState({ title, description, action }) {
  const { colors, spacing } = useTheme();
  return (
    <Card style={{ alignItems: "center", paddingVertical: spacing.xxl }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.input }} />
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800", marginTop: spacing.md }}>
        {title}
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: 14,
          textAlign: "center",
          marginTop: spacing.sm,
        }}
      >
        {description}
      </Text>
      {action ? <View style={{ marginTop: spacing.lg }}>{action}</View> : null}
    </Card>
  );
}
