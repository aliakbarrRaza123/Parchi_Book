import { ImageBackground, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { colors, typography } from "../../constants/tokens";

export function Paper({ children }) {
  return (
    <ImageBackground
      style={ui.page}
      imageStyle={ui.texture}
      resizeMode="repeat"
      source={require("./paper.png")}
    >
      {children}
    </ImageBackground>
  );
}
export function Emerald({ children, style }) {
  return (
    <LinearGradient
      colors={["#0F5132", "#198754"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}
export function Section({ icon, title, danger = false, light = false }) {
  const tint = light ? "white" : danger ? colors.error : colors.primary;
  return (
    <View style={ui.row}>
      <View
        style={[
          ui.icon,
          {
            backgroundColor: light
              ? "rgba(255,255,255,0.15)"
              : danger
                ? colors.errorContainer
                : colors.primaryTint,
          },
        ]}
      >
        <Ionicons name={icon} color={tint} size={19} />
      </View>
      <Text
        accessibilityRole="header"
        style={[
          ui.heading,
          { color: light ? "white" : danger ? colors.error : colors.onSurface },
        ]}
      >
        {title}
      </Text>
    </View>
  );
}
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  texture: { opacity: 0.05, width: "100%", height: "100%" },
  row: { flexDirection: "row", gap: 10, alignItems: "center" },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { ...typography.titleMd, flexShrink: 1, fontFamily: "DMSans_700Bold" },
  header: { borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingBottom: 7 },
  authHeader: {
    paddingHorizontal: 22,
    paddingBottom: 54,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  authIcon: {
    height: 54,
    width: 54,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    marginBottom: 16,
  },
  authTitle: { ...typography.displayLgMobile, color: "white", marginBottom: 6 },
  authBody: { ...typography.bodyLg, color: "#E0F6E8" },
  summary: { borderRadius: 10, padding: 16, gap: 10 },
  value: { ...typography.displayLgMobile, color: "white" },
  white: { ...typography.labelLg, color: "white" },
  muted: { ...typography.bodyMd, color: "#DFF7E9" },
  line: { borderTopWidth: 1, borderColor: "rgba(255,255,255,0.25)", paddingTop: 12 },
  notice: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: colors.primaryTint,
    gap: 8,
    borderWidth: 1,
    borderColor: "#C6E4D4",
  },
  warning: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: "#FFF5F3",
    gap: 8,
    borderWidth: 1,
    borderColor: "#F2C7C2",
  },
  tear: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: "#CCD7D0",
    marginVertical: 5,
  },
  accent: { borderLeftWidth: 3, borderLeftColor: "#198754" },
});
