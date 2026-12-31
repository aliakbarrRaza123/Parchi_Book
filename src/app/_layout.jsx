import { useEffect } from "react";
import { useFonts } from "expo-font";
import { DMSans_600SemiBold, DMSans_700Bold } from "@expo-google-fonts/dm-sans";
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
} from "@expo-google-fonts/hanken-grotesk";
import { DMMono_400Regular, DMMono_500Medium } from "@expo-google-fonts/dm-mono";
import ErrorBoundary from "../components/ErrorBoundary";
import PrivacyGuard from "../components/PrivacyGuard";
import { Stack, SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Text, View } from "react-native";

import { AuthProvider, useAuth } from "../context/AuthContext";
import { useTheme } from "../constants/styles";

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppNavigator() {
  const { colors, styles, headerOptions } = useTheme();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View
        style={[
          styles.screen,
          {
            backgroundColor: colors.primary,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          },
        ]}
      >
        <ActivityIndicator size="large" color={colors.white} />
        <Text style={[styles.subtitle, { color: colors.white }]}>
          Restoring your session…
        </Text>
      </View>
    );
  }

  return (
    <Stack
      key={user?.id || "signed-out"}
      screenOptions={{
        ...headerOptions,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />

      <Stack.Protected guard={!user}>
        <Stack.Screen
          name="sign-in"
          options={{
            title: "Parchi Book",
            headerShown: false,
          }}
        />
      </Stack.Protected>

      <Stack.Protected guard={Boolean(user)}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />

        <Stack.Screen name="customer/[id]" options={{ title: "Customer Ledger" }} />

        <Stack.Screen name="customer/add-entry" options={{ title: "Add Entry" }} />

        <Stack.Screen name="entry/[id]" options={{ title: "Entry Detail" }} />

        <Stack.Screen name="entry/edit" options={{ title: "Edit Entry" }} />

        <Stack.Screen name="entry/cancel" options={{ title: "Cancel Entry" }} />

        <Stack.Screen name="entry/history" options={{ title: "Entry History" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [ready, error] = useFonts({
    DMSans_600SemiBold,
    DMSans_700Bold,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    DMMono_400Regular,
    DMMono_500Medium,
  });
  useEffect(() => {
    if (ready || error) SplashScreen.hideAsync().catch(() => {});
  }, [ready, error]);

  if (!ready && !error) return null;
  if (error) return <Text>Fonts could not load. Please reopen Parchi Book.</Text>;

  return (
    <ErrorBoundary>
      <PrivacyGuard>
        <AuthProvider>
          <StatusBar style="light" />
          <AppNavigator />
        </AuthProvider>
      </PrivacyGuard>
    </ErrorBoundary>
  );
}
