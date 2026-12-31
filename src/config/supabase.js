import "react-native-url-polyfill/auto";
import { validPublicConfig } from "../lib/validation";

import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Supabase ko getItem, setItem aur removeItem functions chahiye.
// Hum in functions ke andar SecureStore use kar rahe hain.
const secureStorage = {
  getItem(key) {
    return SecureStore.getItemAsync(key);
  },

  setItem(key, value) {
    return SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  removeItem(key) {
    return SecureStore.deleteItemAsync(key);
  },
};

export let supabase = null;
export let setupError = "";

const hasConfig =
  supabaseUrl &&
  supabaseKey &&
  !supabaseUrl.includes("YOUR_PROJECT") &&
  !supabaseKey.includes("YOUR_PUBLISHABLE_KEY");

if (hasConfig && validPublicConfig(supabaseUrl, supabaseKey)) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        // Android/iOS: SecureStore.
        // Web: Supabase ki default browser storage.
        ...(Platform.OS !== "web" ? { storage: secureStorage } : {}),

        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  } catch {
    setupError = "Supabase configuration is invalid. Check your .env file.";
  }
} else {
  setupError =
    "Add an HTTPS Supabase URL and sb_publishable_ key to .env, then restart Expo.";
}
