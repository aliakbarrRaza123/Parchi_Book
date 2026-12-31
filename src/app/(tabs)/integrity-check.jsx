import { Emerald, Section, ui } from "../../components/book/Surface";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../context/AuthContext";
import { audit } from "../../lib/audit";
import { Icon } from "../../components/Controls";
import Disclosure from "../../components/Disclosure";
import Screen from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";

export default function Integrity() {
  const { user } = useAuth();
  const { colors, styles } = useTheme();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const generation = useRef(0);
  const lock = useRef(false);
  useFocusEffect(
    useCallback(() => {
      setResult(null);
      setBusy(false);
      lock.current = false;
      return () => {
        generation.current++;
      };
    }, []),
  );
  async function check(approve) {
    if (lock.current) return;
    const ticket = ++generation.current;
    const active = () => generation.current === ticket;
    lock.current = true;
    setBusy(true);
    setResult(null);
    try {
      const report = await audit(user.id, { approve, active });
      if (active()) {
        setResult(report);
      }
    } catch {
      if (active())
        setResult({
          incomplete: true,
          issue:
            "Could not finish the check. Check your connection, session and checkpoint storage.",
        });
    } finally {
      if (active()) {
        setBusy(false);
        lock.current = false;
      }
    }
  }
  const failed = result?.issue && !result.incomplete;
  const heading = failed
    ? result.entry
      ? "Broken at entry #" + result.entry.sequence_no
      : "Integrity alert"
    : result?.incomplete
      ? "Verification incomplete"
      : "Device checkpoint matches";
  const color = failed
    ? colors.error
    : result?.incomplete
      ? colors.primary
      : colors.success;
  return (
    <Screen>
      <Emerald style={ui.summary}>
        <Section light icon="shield-checkmark-outline" title="Verify Hash Chain" />
        <Text style={ui.muted}>
          Compare your records with the copy saved on this device. The app downloads photos
          to check them too.
        </Text>
        <AppButton
          fullWidth
          variant="secondary"
          title="Check Chain"
          icon="verified-user"
          onPress={() => check()}
          loading={busy}
        />
      </Emerald>
      {!result ? (
        <View style={[styles.card, styles.rowWrap]}>
          <Icon name="time-outline" />
          <Text accessibilityLiveRegion="polite" style={styles.label}>
            {busy ? "Checking records and photos…" : "No check run yet"}
          </Text>
        </View>
      ) : (
        <View style={[styles.card, { borderColor: color }]}>
          <View style={styles.rowWrap}>
            <Icon
              name={failed ? "gpp-bad" : result.incomplete ? "info" : "verified-user"}
              color={color}
            />
            <Text accessibilityLiveRegion="polite" style={[styles.name, { color }]}>
              {heading}
            </Text>
          </View>
          {!!result.issue && (
            <Text accessibilityRole="alert" style={styles.label}>
              {result.issue}
            </Text>
          )}
          {!!result.customer && (
            <Text style={styles.subtitle}>
              {result.customer.name}
              {result.entry ? " · Entry #" + result.entry.sequence_no : ""}
            </Text>
          )}
          {result.issue === "Customer missing" && (
            <Text selectable style={styles.subtitle}>
              Missing customer ID {result.key}
            </Text>
          )}
          {result.expected !== undefined && (
            <Text style={styles.label}>
              Expected {result.expected} entries · Found {result.actual}
            </Text>
          )}
          {!!result.entry && (
            <AppButton
              title={"Open entry #" + result.entry.sequence_no}
              accessibilityLabel="Open Failed Entry"
              variant="outline"
              href={{ pathname: "/entry/[id]", params: { id: result.entry.id } }}
            />
          )}
          {!failed && result.records && (!result.issue || !!result.review) && (
            <>
              <Text style={styles.label}>
                {Object.keys(result.records).length} customers · {result.count} entries ·{" "}
                {result.photos} photos
              </Text>
              <Text style={styles.subtitle}>
                Entry hashes and links checked. {result.legacy} older entries rely on the
                baseline for notes, links and photos.
              </Text>
            </>
          )}
          {!!result.review && (
            <>
              <Text style={styles.subtitle}>
                Compare these records with your receipts first. Earlier changes cannot be
                ruled out. Only approve records you recognise.
              </Text>
              {Object.entries(result.details).map(([id, { customer, entries }]) => (
                <Text key={id} style={styles.subtitle}>
                  {customer.name} · {entries.length} entries
                </Text>
              ))}
              <AppButton
                title={
                  result.first ? "Trust reviewed baseline" : "Approve reviewed additions"
                }
                onPress={() => check(result.review)}
              />
            </>
          )}
          {result.incomplete && !result.review && (
            <AppButton title="Retry" onPress={() => check()} />
          )}
          {!result.issue && (
            <Text style={styles.subtitle}>
              Keep your original WhatsApp receipts. You can compare their hashes with the
              matching entries.
            </Text>
          )}
        </View>
      )}
      {!!result?.history?.length && (
        <View style={styles.card}>
          <Text style={styles.label}>Recent successful checks on this device</Text>
          {result.history.map((h, i) => (
            <Text style={styles.subtitle} key={i}>
              {new Date(h.time).toLocaleString()} · {h.count} entries
            </Text>
          ))}
        </View>
      )}
      <Disclosure title="Check limitations">
        <Text style={styles.subtitle}>
          The app checks for changes. It cannot tell whether the original sale or amount was
          correct.
        </Text>
        <Text style={styles.subtitle}>
          A database owner can rewrite the records and hashes. Your saved checkpoint helps
          detect this.
        </Text>
        <Text style={styles.subtitle}>
          Changing phones, clearing app data or uninstalling can leave you without the
          checkpoint. Check your receipts before trusting a new one.
        </Text>
        <Text style={styles.subtitle}>
          A receipt lets you compare that entry’s hash manually. It cannot restore your
          whole ledger or checkpoint.
        </Text>
        <Text style={styles.subtitle}>
          You need internet access to check all saved entries and photos.
        </Text>
      </Disclosure>
    </Screen>
  );
}
