import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Paper } from "./book/Surface";
import { Skeleton } from "./ui";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useTheme } from "../constants/styles";
import AppButton from "./AppButton";
export default function Screen({ title, children }) {
  const insets = useSafeAreaInsets();
  const { styles } = useTheme();
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={90}
    >
      <Paper>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(32, insets.bottom + 20) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {!!title && <Text style={styles.title}>{title}</Text>}
          {children}
        </ScrollView>
      </Paper>
    </KeyboardAvoidingView>
  );
}
export function LoadState({ loading, error, retry }) {
  const { styles } = useTheme();
  return loading ? (
    <Skeleton />
  ) : error ? (
    <View style={styles.card}>
      <Text style={styles.error}>{error}</Text>
      <AppButton title="Retry" onPress={retry} />
    </View>
  ) : null;
}
