import { useEffect } from "react";
import { Text } from "react-native";
import { useTheme } from "../context/ThemeContext";
import Card from "./Card";

export default function Toast({ message, tone = "info", visible = true, onHide }) {
  const { colors, radius, spacing } = useTheme();
  useEffect(() => {
    if (!message || !onHide) return;
    const timer = setTimeout(onHide, 3500);
    return () => clearTimeout(timer);
  }, [message, onHide]);
  if (!visible || !message) return null;
  const background =
    tone === "error" ? colors.danger : tone === "success" ? colors.success : colors.surfaceElevated;
  return (
    <Card
      style={{
        position: "absolute",
        left: spacing.lg,
        right: spacing.lg,
        bottom: spacing.xxl,
        borderRadius: radius.lg,
        backgroundColor: background,
        alignItems: "center",
        zIndex: 20,
      }}
    >
      <Text style={{ color: tone === "info" ? colors.text : "#FFFFFF", fontWeight: "700" }}>
        {message}
      </Text>
    </Card>
  );
}
