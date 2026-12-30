import { View } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Skeleton({ width = "100%", height = 16, radius = 8, style }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLabel="Loading"
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.border, opacity: 0.7 },
        style,
      ]}
    />
  );
}
