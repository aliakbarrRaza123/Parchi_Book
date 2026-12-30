import LineIcon from "./LineIcon";
import { Modal as NativeModal, TextInput, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { useTheme } from "../constants/styles";
import AppButton from "./AppButton";

export function Card({ children, style }) {
  const { styles } = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      style={[styles.card, style]}
    >
      {children}
    </Animated.View>
  );
}
export function Input({ label, style, icon, prefix, ...props }) {
  const { styles, colors } = useTheme();
  const input = (
    <TextInput
      placeholderTextColor={colors.muted}
      accessibilityLabel={label || props.accessibilityLabel}
      {...props}
      style={[
        styles.input,
        icon || prefix ? styles.searchInput : null,
        prefix && { fontSize: 20, fontFamily: "DMSans_700Bold", color: colors.primary },
        props.multiline && { textAlignVertical: "top", minHeight: 86 },
        style,
      ]}
    />
  );
  const field =
    icon || prefix ? (
      <View style={[styles.searchBar, { gap: 8 }]}>
        {icon ? (
          <LineIcon name={icon} color={colors.outline} size={21} />
        ) : (
          <Text style={[styles.label, { color: colors.primary }]}>{prefix}</Text>
        )}
        {input}
      </View>
    ) : (
      input
    );
  return label ? (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      {field}
    </View>
  ) : (
    field
  );
}
export function Badge({ label, tone = "info" }) {
  const { colors } = useTheme();
  const { typography } = useTheme();
  const [backgroundColor, color] = {
    goods: [colors.accentContainer, colors.onAccentContainer],
    paid: [colors.successContainer, colors.onSuccessContainer],
    due: [colors.errorContainer, colors.onErrorContainer],
    edited: [colors.accentContainer, colors.onAccentContainer],
    cancelled: [colors.errorContainer, colors.onErrorContainer],
  }[tone] || [colors.primaryTint, colors.onPrimaryTint];
  return (
    <Text
      style={[
        typography.labelSm,
        {
          backgroundColor,
          color,
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          alignSelf: "flex-start",
        },
      ]}
    >
      {label}
    </Text>
  );
}
export { Input as Field };
export function EmptyState({ title, message, action, onPress }) {
  const { styles, colors } = useTheme();
  return (
    <Card style={{ paddingVertical: 28, alignItems: "center" }}>
      <LineIcon accessible={false} name="inbox" size={32} color={colors.primary} />
      <Text style={styles.name}>{title}</Text>
      <Text style={[styles.subtitle, { textAlign: "center" }]}>{message}</Text>
      <AppButton title={action} onPress={onPress} />
    </Card>
  );
}
export function Skeleton() {
  const { colors, styles } = useTheme();
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel="Loading records"
      accessibilityState={{ busy: true }}
    >
      {[0, 1, 2].map((row) => (
        <View key={row} style={[styles.row, { paddingVertical: 12 }]}>
          <View style={{ flex: 1, gap: 8 }}>
            <View
              style={{
                height: 16,
                width: "75%",
                backgroundColor: colors.surfaceHigh,
                borderRadius: 8,
              }}
            />
            <View
              style={{
                height: 12,
                width: "90%",
                backgroundColor: colors.surfaceContainer,
                borderRadius: 8,
              }}
            />
          </View>
          <View
            style={{
              height: 18,
              width: "25%",
              backgroundColor: colors.surfaceHigh,
              borderRadius: 8,
            }}
          />
        </View>
      ))}
      <Text style={styles.subtitle}>Loading records…</Text>
    </View>
  );
}
export function Snackbar({ message, onDismiss }) {
  const { styles, colors } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: colors.successBg }]}
    >
      <Text style={{ color: colors.success }}>{message}</Text>
      {onDismiss && <AppButton title="Dismiss" variant="outline" onPress={onDismiss} />}
    </View>
  );
}
export function Modal({ children, transparent, ...props }) {
  const { colors } = useTheme();
  return (
    <NativeModal transparent={transparent} {...props}>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: transparent ? "transparent" : colors.background,
        }}
        accessibilityViewIsModal
      >
        {children}
      </SafeAreaView>
    </NativeModal>
  );
}
