import { Emerald, ui } from "./book/Surface";
import LineIcon from "./LineIcon";
import {
  useWindowDimensions,
  Pressable,
  Text,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AppButton from "./AppButton";
import { Modal } from "./ui";
import { useTheme } from "../constants/styles";

export function Icon({ name, size = 22, color }) {
  const { colors } = useTheme();
  return (
    <LineIcon accessible={false} name={name} size={size} color={color || colors.primary} />
  );
}
export function IconButton({ label, icon, onPress, disabled }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surfaceLow,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={icon} />
    </Pressable>
  );
}
export function TopBar({ title, subtitle, right, back = false }) {
  const { colors, styles, typography, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <Emerald style={[ui.header, { paddingTop: insets.top }]}>
      <View
        style={[
          styles.row,
          {
            paddingHorizontal: 16,
            paddingVertical: 10,
            minHeight: 60,
            width: "100%",
            maxWidth: layout.maxWidth,
            alignSelf: "center",
          },
        ]}
      >
        {back ? (
          <IconButton
            label="Go back"
            icon="arrow-back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/(tabs)/customers")
            }
          />
        ) : (
          <Icon name="verified-user" size={26} color="white" />
        )}
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            style={[typography.headlineMd, { color: colors.white }]}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text style={[typography.labelSm, { color: "#DDF8EB" }]}>{subtitle}</Text>
          )}
        </View>
        {right}
      </View>
    </Emerald>
  );
}
export function Sheet({ visible, onClose, title, children, busy, closeLabel = "Close" }) {
  const { colors, styles, layout } = useTheme();
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={() => !busy && onClose()}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          backgroundColor: colors.overlay,
          justifyContent: "flex-end",
          padding: 12,
        }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{
            flexGrow: 0,
            maxHeight: "100%",
            width: "100%",
            maxWidth: layout.sheetMaxWidth,
            alignSelf: "center",
            backgroundColor: colors.surfaceLowest,
            borderRadius: 10,
          }}
          contentContainerStyle={{ padding: 16, gap: 14 }}
        >
          <View
            style={[
              styles.row,
              { paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.name, { flex: 1 }]}>{title}</Text>
            <IconButton disabled={busy} label={closeLabel} icon="close" onPress={onClose} />
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function SegmentedControl({ options, value, onChange, disabled }) {
  const { colors, styles, shadows } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 12,
        backgroundColor: colors.surfaceContainer,
      }}
    >
      {options.map(([id, label, accessibilityLabel]) => (
        <Pressable
          key={id}
          accessibilityLabel={accessibilityLabel || label}
          accessibilityRole="button"
          accessibilityState={{ selected: id === value, disabled: !!disabled }}
          disabled={disabled}
          onPress={() => onChange(id)}
          style={[
            {
              flex: 1,
              padding: 8,
              minHeight: 44,
              borderRadius: 10,
              justifyContent: "center",
            },
            value === id && { ...shadows.card, backgroundColor: colors.primary },
          ]}
        >
          <Text
            style={[
              styles.label,
              {
                textAlign: "center",
                color: value === id ? colors.white : colors.onSurfaceVariant,
              },
            ]}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function ListRow({ children, ...props }) {
  const { colors, styles } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        styles.row,
        (width < 350 || fontScale > 1.2) && {
          flexDirection: "column",
          alignItems: "stretch",
        },
        {
          padding: 14,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: colors.border,
          marginBottom: 12,
          backgroundColor: pressed ? colors.surfaceLow : colors.white,
          elevation: 1,
          shadowOpacity: 0.03,
          shadowRadius: 8,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Fab({ label, onPress, bottom = 20 }) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        ...shadows.card,
        position: "absolute",
        bottom,
        right: 16,
        backgroundColor: colors.primary,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center",
        elevation: 2,
      }}
    >
      <Icon name="add" color={colors.onPrimary} size={28} />
    </Pressable>
  );
}
export function MonoChip({ children }) {
  const { colors, typography } = useTheme();
  return (
    <Text
      selectable
      style={[
        typography.monoSm,
        {
          backgroundColor: colors.surfaceLowest,
          color: colors.onSurface,
          padding: 12,
          borderRadius: 10,
        },
      ]}
    >
      {children}
    </Text>
  );
}
export const PrimaryButton = (props) => (
  <AppButton fullWidth {...props} variant="primary" />
);
export const OutlineButton = (props) => <AppButton {...props} variant="outline" />;
