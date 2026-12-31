import { createContext, useContext, useEffect, useState } from "react";

import { AppState, Platform } from "react-native";
import { supabase, setupError } from "../config/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [sessionError, setSessionError] = useState("");

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    let receivedAuthEvent = false;

    // Login, logout aur session refresh par yeh listener chalta hai.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      receivedAuthEvent = true;
      setUser(session?.user ?? null);
      setSessionError("");
      setLoading(false);
    });

    // App start hone par pehle se saved session check karo.
    async function restoreSession() {
      try {
        const { data: sessionData, error } = await supabase.auth.getSession();

        if (!active || receivedAuthEvent) return;
        if (error) throw error;

        setUser(sessionData.session?.user ?? null);
      } catch {
        if (active && !receivedAuthEvent) {
          setSessionError("Could not restore your session. Please sign in again.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();

    // Phone par foreground mein token refresh chalta rahe.
    let appStateSubscription;

    if (Platform.OS !== "web") {
      function updateRefresh(state) {
        if (state === "active") {
          supabase.auth.startAutoRefresh().catch(() => {
            if (active) setSessionError("Session refresh failed. Check your connection.");
          });
        } else {
          supabase.auth.stopAutoRefresh().catch(() => {});
        }
      }

      updateRefresh(AppState.currentState);

      appStateSubscription = AppState.addEventListener("change", updateRefresh);
    }

    return () => {
      active = false;
      data.subscription.unsubscribe();
      appStateSubscription?.remove();

      if (Platform.OS !== "web") {
        supabase.auth.stopAutoRefresh().catch(() => {});
      }
    };
  }, []);

  function getClient() {
    if (!supabase) {
      throw new Error(setupError || "Supabase is not configured.");
    }

    return supabase;
  }

  async function signIn(email, password) {
    const { error } = await getClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) throw error;
  }

  async function signUp(name, email, password) {
    const { data, error } = await getClient().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
        },
      },
    });

    if (error) throw error;

    // Confirm email enabled ho to session abhi null hota hai.
    return data;
  }

  async function verifyEmail(email, token) {
    const { error } = await getClient().auth.verifyOtp({
      email: email.trim(),
      token,
      type: "email",
    });
    if (error) throw error;
  }
  async function resendEmail(email) {
    const { error } = await getClient().auth.resend({
      type: "signup",
      email: email.trim(),
    });

    if (error) throw error;
  }

  async function logout() {
    const { error } = await getClient().auth.signOut({
      scope: "local",
    });

    if (error) throw error;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        setupError,
        sessionError,
        signIn,
        signUp,
        verifyEmail,
        resendEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
