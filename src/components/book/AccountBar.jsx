import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../../context/AuthContext";
import { TopBar, Sheet, OutlineButton } from "../../components/Controls";
import { useTheme } from "../../constants/styles";

export function AccountBar({ title, compact }) {
  const { user, logout } = useAuth();
  const { styles, colors, typography } = useTheme();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const displayName = user?.user_metadata?.full_name || "Parchi Book";

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
    } catch {
      setLogoutError("Could not log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      {compact ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Account"
          hitSlop={8}
          onPress={() => setOpen(true)}
        >
          <Ionicons name="person-circle-outline" size={28} color="white" />
        </Pressable>
      ) : (
        <TopBar
          title={title}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Account"
              style={{ maxWidth: "38%", minHeight: 44, justifyContent: "center" }}
              onPress={() => setOpen(true)}
            >
              <Text numberOfLines={2} style={[typography.labelSm, { color: colors.white }]}>
                {displayName}
              </Text>
            </Pressable>
          }
        />
      )}
      <Sheet
        title="Account"
        visible={open}
        onClose={() => setOpen(false)}
        busy={loggingOut}
      >
        <View style={styles.row}>
          <Ionicons name="person-circle-outline" size={42} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.subtitle}>{user?.email}</Text>
          </View>
        </View>
        {!!logoutError && (
          <Text accessibilityRole="alert" style={styles.error}>
            {logoutError}
          </Text>
        )}
        <OutlineButton
          title="Log out"
          accessibilityLabel="Logout"
          loading={loggingOut}
          onPress={handleLogout}
        />
      </Sheet>
    </>
  );
}
