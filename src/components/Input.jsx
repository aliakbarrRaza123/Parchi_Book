import { Text, TextInput, View } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Input({ label, error, style, ...props }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: "700" }}>{label}</Text>
      ) : null}
      <TextInput
        {...props}
        accessibilityLabel={props.accessibilityLabel || label}
        placeholderTextColor={colors.textSecondary}
        style={[
          {
            minHeight: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            backgroundColor: colors.input,
            color: colors.text,
            paddingHorizontal: spacing.md,
            fontSize: 16,
          },
          style,
        ]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 13 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
