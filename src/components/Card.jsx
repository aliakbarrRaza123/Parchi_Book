import { View } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Card({ children, style }) {
  const { colors, radius, shadows, spacing } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          padding: spacing.lg,
        },
        shadows.card,
        style,
      ]}
    >
      {children}
    </View>
  );
}
