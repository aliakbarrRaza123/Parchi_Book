import { Section, ui } from "../../components/book/Surface";
import { TopBar, Sheet } from "../../components/Controls";
import { Badge, Card, Input as TextInput } from "../../components/ui";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { useAuth } from "../../context/AuthContext";
import { useLoad } from "../../hooks/useLoad";
import { cancelEntry, getDetail, failure } from "../../lib/api";
import { checkpointAfterSave } from "../../lib/audit";
import { dateLabel } from "../../lib/display";
import { balanceLabel, balanceOf, money, transactionIndex } from "../../lib/ledger";
import { cancelErrors } from "../../lib/validation";
import Screen, { LoadState } from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";

export default function CancelEntry() {
  const { styles } = useTheme();
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(useCallback(() => getDetail(id), [id]));
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [hasRequest, setHasRequest] = useState(false);
  const request = useRef(null);
  const lock = useRef(false);
  const mounted = useRef(true);

  useFocusEffect(
    useCallback(() => {
      mounted.current = true;
      return () => {
        mounted.current = false;
      };
    }, []),
  );

  const tx = data ? transactionIndex(data.entries) : null;
  const group = tx ? tx.groupFor(data.entry) : null;
  const target = group?.original ?? null;
  const formErrors = group ? cancelErrors({ reason }) : {};
  const balanceNow = data ? balanceOf(data.entries) : 0;
  const afterBalance = group ? balanceNow - group.net : balanceNow;
  const frozen = busy || hasRequest;

  function reviewCancel() {
    setSubmitted(true);
    if (Object.keys(formErrors).length > 0) {
      setMessage("Explain why this entry is being cancelled.");
      return;
    }
    setMessage("");
    Keyboard.dismiss();
    setReview(true);
  }

  async function save() {
    if (lock.current) return;
    setSubmitted(true);
    if (Object.keys(cancelErrors({ reason })).length > 0) {
      setMessage("Explain why this entry is being cancelled.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!request.current) {
        setHasRequest(true);
        request.current = {
          id: Crypto.randomUUID(),
          userId: user.id,
          customerId: data.customer.id,
          targetId: target.id,
          eventKind: "cancel",
          reason: reason.trim(),
        };
      }
      const p = request.current;
      // A retry always belongs to the original account, customer and target entry.
      if (
        p.userId !== user.id ||
        p.customerId !== data.customer.id ||
        p.targetId !== target.id
      )
        return;
      await cancelEntry(p);
      const checkpoint = await checkpointAfterSave(p);
      if (!mounted.current) return;
      router.replace({
        pathname: "/entry/[id]",
        params: { id: target.id, saved: "cancel", checkpoint },
      });
    } catch (e) {
      if (mounted.current) setMessage(failure(e) + " Tap Retry to try again.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen
        options={{
          header: () => <TopBar back title="Cancel Entry" subtitle={data?.customer.name} />,
        }}
      />
      <LoadState loading={loading} error={error} retry={reload} />
      {data && !loading && !error && (
        <>
          {!group ? (
            <Card>
              <Text style={styles.error}>Could not find this entry in the ledger.</Text>
              <AppButton
                title="Back to Ledger"
                variant="outline"
                href={{
                  pathname: "/customer/[id]",
                  params: { id: data.customer.id },
                }}
              />
            </Card>
          ) : group.cancelled ? (
            <Card>
              <Badge label="Cancelled" tone="cancelled" />
              <Text style={styles.name}>
                Entry #{target.sequence_no} is already cancelled
              </Text>
              <Text style={styles.subtitle}>
                Cancelled entries cannot be edited or cancelled again.
              </Text>
              <View style={styles.rowWrap}>
                <AppButton
                  title="View History"
                  variant="outline"
                  href={{
                    pathname: "/entry/history",
                    params: { id: target.id },
                  }}
                />
                <AppButton
                  title={`Back to Entry #${target.sequence_no}`}
                  variant="outline"
                  href={{ pathname: "/entry/[id]", params: { id: target.id } }}
                />
              </View>
            </Card>
          ) : (
            <>
              <Card style={ui.warning}>
                <Section icon="alert-circle-outline" title="Reverse this entry" danger />
                <Text style={styles.subtitle}>
                  The amount will be reversed. The original entry stays in history as
                  cancelled.
                </Text>
                <View style={styles.rowWrap}>
                  <Badge
                    label={target.type === "goods" ? "Goods" : "Payment"}
                    tone={target.type === "goods" ? "goods" : "paid"}
                  />
                  {group.edited && <Badge label="Edited" tone="edited" />}
                </View>
                <Text style={styles.name}>
                  Entry #{target.sequence_no} · {dateLabel(target.entry_date)}
                </Text>
                <Text style={[styles.balance, { color: "#B42318" }]}>
                  {money(group.effectiveAmount)}
                </Text>
                {!!group.effectiveNote && (
                  <Text style={styles.subtitle}>{group.effectiveNote}</Text>
                )}
              </Card>

              <View style={{ gap: 6 }}>
                <TextInput
                  label="Reason for cancellation"
                  accessibilityLabel="Reason for cancellation"
                  placeholder="Explain why this entry is being cancelled"
                  value={reason}
                  onChangeText={setReason}
                  editable={!frozen}
                  multiline
                  maxLength={1000}
                  style={{ minHeight: 96, textAlignVertical: "top" }}
                />
                {submitted && formErrors.reason && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {formErrors.reason}
                  </Text>
                )}
              </View>

              <Card>
                <Text style={styles.subtitle}>
                  Balance now: {balanceLabel(balanceNow)} · {money(Math.abs(balanceNow))}
                </Text>
                <Text style={styles.name}>
                  After cancel: {balanceLabel(afterBalance)} ·{" "}
                  {money(Math.abs(afterBalance))}
                </Text>
              </Card>

              {!!message && <Text style={styles.error}>{message}</Text>}
              <AppButton
                fullWidth
                variant="danger"
                title={hasRequest ? "Retry Cancel Entry" : "Review Cancellation"}
                loading={busy}
                disabled={busy}
                onPress={hasRequest ? save : reviewCancel}
              />
            </>
          )}
        </>
      )}
      {group && !group.cancelled && (
        <Sheet
          visible={review}
          onClose={() => setReview(false)}
          busy={busy}
          title="Confirm cancellation"
        >
          <Text style={styles.subtitle}>
            {data.customer.name} · Entry #{target.sequence_no}
          </Text>
          <Text style={styles.label}>Amount to reverse</Text>
          <Text style={[styles.balance, { color: "#B42318" }]}>
            {money(group.effectiveAmount)}
          </Text>
          <Text style={styles.label}>Reason</Text>
          <Text style={styles.subtitle}>{reason.trim()}</Text>
          <Text style={styles.subtitle}>
            Balance after cancel: {balanceLabel(afterBalance)} ·{" "}
            {money(Math.abs(afterBalance))}
          </Text>
          <Text style={styles.subtitle}>This cannot be undone.</Text>
          <View style={styles.rowWrap}>
            <AppButton
              variant="danger"
              title="Confirm & cancel entry"
              loading={busy}
              onPress={() => {
                setReview(false);
                save();
              }}
            />
            <AppButton
              title="Keep entry"
              variant="outline"
              disabled={busy}
              onPress={() => setReview(false)}
            />
          </View>
        </Sheet>
      )}
    </Screen>
  );
}
