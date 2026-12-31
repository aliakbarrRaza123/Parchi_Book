import { useEffect, useState } from "react";
import { AppState, Platform, Text, View } from "react-native";
import * as ScreenCapture from "expo-screen-capture";

// Native capture blocking covers passwords too; no screenshot-listener permission.
const skipCapture =
  Platform.OS === "web" ||
  (__DEV__ && process.env.EXPO_PUBLIC_ALLOW_SCREENSHOTS === "true");
export default function PrivacyGuard({ children }) {
  const [active, setActive] = useState(AppState.currentState === "active");
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(skipCapture);
  useEffect(() => {
    let mounted = true;
    if (!skipCapture) {
      ScreenCapture.preventScreenCaptureAsync("parchi-book")
        .then(async () => {
          if (Platform.OS === "ios") await ScreenCapture.enableAppSwitcherProtectionAsync();
          if (mounted) setReady(true);
        })
        .catch(() => {
          if (mounted) setFailed(true);
        });
    }
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return (
    <View style={{ flex: 1 }}>
      {ready && children}
      {(!ready || !active) && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#0F5132",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
          accessibilityViewIsModal
        >
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>
            Parchi Book
          </Text>
          {failed && (
            <Text style={{ color: "#DFF7E9", marginTop: 12, textAlign: "center" }}>
              Privacy protection could not start. Close and reopen the app.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
