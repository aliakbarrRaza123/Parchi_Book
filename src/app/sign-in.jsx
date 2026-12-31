import { Paper, Emerald, ui } from "../components/book/Surface";
import { Icon, SegmentedControl } from "../components/Controls";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Input } from "../components/ui";
import AppButton from "../components/AppButton";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../constants/styles";
import { failure } from "../lib/errors";
import { cleanText, validName, validPassword } from "../lib/validation";

function PasswordField({ label, value, onChangeText, signup, disabled, error }) {
  const { styles } = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ position: "relative" }}>
        <Input
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          icon="lock"
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={signup ? "new-password" : "current-password"}
          editable={!disabled}
          style={{ paddingEnd: 58 }}
        />
        <Pressable
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onPress={() => setVisible(!visible)}
          style={{
            position: "absolute",
            end: 0,
            top: 0,
            bottom: 0,
            width: 52,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={visible ? "visibility-off" : "visibility"} />
        </Pressable>
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
export default function SignInScreen() {
  const { styles } = useTheme();
  const insets = useSafeAreaInsets();
  const { signIn, signUp, verifyEmail, resendEmail, setupError, sessionError } = useAuth();
  const requestLock = useRef(false);
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const signup = mode === "signup";
  const verify = mode === "verify";
  const [code, setCode] = useState("");
  const failures = useRef(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  function changeMode(next) {
    setCode("");
    setMode(next);
    setError("");
    setErrors({});
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  }
  function validate() {
    const fields = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      fields.email = "Enter a valid email address.";
    if (signup && !validName(name))
      fields.name = "Use 2 to 60 characters without control characters.";
    if (!password) fields.password = "Enter your password.";
    else if (signup && !validPassword(password))
      fields.password = "Use at least 8 characters with a letter and a digit.";
    if (signup && password !== confirmPassword) fields.confirm = "Passwords do not match.";
    return fields;
  }
  async function submit() {
    if (requestLock.current || setupError) return;
    if (!signup && !verify && seconds) return;
    if (verify) {
      if (!/^\d{6,10}$/.test(code.trim())) {
        setError("Enter the code from your email.");
        return;
      }
      requestLock.current = true;
      setBusy(true);
      setError("");
      try {
        await verifyEmail(email, code.trim());
      } catch {
        setError("Verification failed. Check your code or request a new one.");
      } finally {
        requestLock.current = false;
        setBusy(false);
      }
      return;
    }
    const fields = validate();
    setErrors(fields);
    setError("");
    setMessage("");
    if (Object.keys(fields).length) return;
    requestLock.current = true;
    setBusy(true);
    try {
      if (signup) {
        const data = await signUp(cleanText(name), email, password);
        if (!data.session) {
          changeMode("verify");
          setMessage("Check your inbox and spam folder for a confirmation link or code.");
        }
      } else await signIn(email, password);
    } catch (e) {
      if (signup) setError(failure(e));
      else {
        failures.current++;
        if (failures.current >= 5) {
          failures.current = 0;
          setSeconds(60);
        }
        setError("Sign-in failed. Check your details, email confirmation and connection.");
      }
    } finally {
      requestLock.current = false;
      setBusy(false);
    }
  }
  async function resend() {
    if (requestLock.current || setupError) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    requestLock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await resendEmail(email);
      setMessage(
        "If this account needs confirmation, an email has been requested. Check your inbox and spam folder.",
      );
    } catch (e) {
      setError(failure(e));
    } finally {
      requestLock.current = false;
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <Paper>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        >
          <Emerald style={[ui.authHeader, { paddingTop: insets.top + 36 }]}>
            <View style={{ width: "100%", maxWidth: 460, alignSelf: "center" }}>
              <View style={ui.authIcon} accessibilityLabel="Parchi Book logo">
                <Icon name="receipt-long" color="white" size={33} />
              </View>
              <Text style={ui.authTitle}>Parchi Book</Text>
              <Text style={ui.authBody}>
                {verify
                  ? "One last step to verify your email."
                  : signup
                    ? "Create a ledger for your shop."
                    : "Your customers, receipts and balances in one place."}
              </Text>
            </View>
          </Emerald>
          <View
            style={{
              width: "100%",
              maxWidth: 492,
              paddingHorizontal: 16,
              alignSelf: "center",
              marginTop: -30,
              gap: 20,
            }}
          >
            <View style={[styles.card, { gap: 16, padding: 18 }]}>
              {verify ? (
                <>
                  <Text style={styles.name}>Confirm your email</Text>
                  <Text style={styles.subtitle}>
                    Open your confirmation link and return to Sign In, or enter the code if
                    your email contains one.
                  </Text>
                </>
              ) : (
                <SegmentedControl
                  disabled={busy}
                  options={[
                    ["signin", "Sign In", "Back to Sign In"],
                    ["signup", "Create Account", "Create account"],
                  ]}
                  value={mode}
                  onChange={(next) => next !== mode && changeMode(next)}
                />
              )}
              {!!(setupError || sessionError) && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {setupError || sessionError}
                </Text>
              )}
              {signup && (
                <View style={{ gap: 6 }}>
                  <Input
                    icon="person-outline"
                    label="Your name"
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    maxLength={60}
                    editable={!busy}
                  />
                  {!!errors.name && (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {errors.name}
                    </Text>
                  )}
                </View>
              )}
              <View style={{ gap: 6 }}>
                <Input
                  label="Email"
                  accessibilityLabel="Email address"
                  icon="mail"
                  placeholder="you@shopname.com"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  autoComplete="email"
                  editable={!busy}
                />
                {!!errors.email && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {errors.email}
                  </Text>
                )}
              </View>
              {verify && (
                <Input
                  label="Email code"
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  editable={!busy}
                  maxLength={10}
                />
              )}
              {!verify && (
                <PasswordField
                  key={mode}
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  signup={signup}
                  disabled={busy}
                  error={errors.password}
                />
              )}
              {signup && (
                <>
                  <Text style={styles.subtitle}>
                    Choose at least 8 characters with a letter and a digit.
                  </Text>
                  <PasswordField
                    label="Confirm password"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    signup
                    disabled={busy}
                    error={errors.confirm}
                  />
                </>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              )}
              {!!message && (
                <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
                  {message}
                </Text>
              )}
              <AppButton
                fullWidth
                title={
                  signup
                    ? "Create Account"
                    : verify
                      ? "Verify code"
                      : seconds
                        ? "Try again in " + seconds + "s"
                        : "Sign In"
                }
                onPress={submit}
                loading={busy}
                disabled={!!setupError || (!signup && !verify && seconds > 0)}
              />
              {!signup && (
                <AppButton
                  fullWidth
                  title={verify ? "Back to Sign In" : "Confirm email"}
                  variant="link"
                  disabled={busy}
                  onPress={() => changeMode(verify ? "signin" : "verify")}
                />
              )}
              {verify && (
                <AppButton
                  fullWidth
                  title="Resend Email"
                  variant="outline"
                  onPress={resend}
                  disabled={busy || !!setupError}
                />
              )}
            </View>
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              Changes are saved in your ledger history.
            </Text>
          </View>
        </ScrollView>
      </Paper>
    </KeyboardAvoidingView>
  );
}
