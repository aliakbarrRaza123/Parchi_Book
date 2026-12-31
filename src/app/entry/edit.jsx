import { Section, ui } from "../../components/book/Surface";
import { TopBar, Sheet } from "../../components/Controls";
import { Badge, Card, Input as TextInput } from "../../components/ui";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { useAuth } from "../../context/AuthContext";
import { useLoad } from "../../hooks/useLoad";
import { editEntry, getDetail, failure } from "../../lib/api";
import { checkpointAfterSave } from "../../lib/audit";
import { dateLabel } from "../../lib/display";
import { balanceLabel, balanceOf, money, transactionIndex } from "../../lib/ledger";
import { editErrors } from "../../lib/validation";
import Screen, { LoadState } from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";

export default function EditEntry() {
  const { styles } = useTheme();
  const { id } = useLocalSearchParams();
  const { data, loading, error, reload } = useLoad(useCallback(() => getDetail(id), [id]));
  const tx = data ? transactionIndex(data.entries) : null;
  const group = tx ? tx.groupFor(data.entry) : null;
  const target = group?.original ?? null;

  return (
    <Screen>
      <Stack.Screen
        options={{
          header: () => <TopBar back title="Edit Entry" subtitle={data?.customer.name} />,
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
              <Text style={styles.name}>Entry #{target.sequence_no} is cancelled</Text>
              <Text style={styles.subtitle}>Cancelled entries cannot be edited.</Text>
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
            <EditForm
              key={`${group.id}:${group.effectiveAmount}:${group.effectiveNote ?? ""}`}
              data={data}
              group={group}
              target={target}
            />
          )}
        </>
      )}
    </Screen>
  );
}

function EditForm({ data, group, target }) {
  const { styles } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  // Pre-fill from the latest effective state, never from the raw original row.
  const [amount, setAmount] = useState(() => String(group.effectiveAmount));
  const [description, setDescription] = useState(() => group.effectiveNote ?? "");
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

  const effectiveAmount = group.effectiveAmount;
  const effectiveNote = group.effectiveNote ?? "";
  const formErrors = editErrors({
    amount,
    note: description,
    reason,
    effectiveAmount,
    effectiveNote,
  });
  const amountValid = /^\d+$/.test(amount) && !formErrors.amount;
  const parsedAmount = amountValid ? Number(amount) : null;
  const delta =
    parsedAmount != null
      ? (target.type === "goods" ? parsedAmount : -parsedAmount) - group.net
      : 0;
  const balanceNow = balanceOf(data.entries);
  const afterBalance = balanceNow + delta;
  const frozen = busy || hasRequest;

  function reviewEntry() {
    setSubmitted(true);
    if (Object.keys(formErrors).length > 0) {
      setMessage("Check the highlighted fields.");
      return;
    }
    setMessage("");
    Keyboard.dismiss();
    setReview(true);
  }

  async function save() {
    if (lock.current) return;
    setSubmitted(true);
    const problem = Object.keys(
      editErrors({
        amount,
        note: description,
        reason,
        effectiveAmount,
        effectiveNote,
      }),
    ).length;
    if (problem) {
      setMessage("Check the highlighted fields.");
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
          eventKind: "edit",
          revisedAmount: Number(amount),
          revisedNote: description.trim(),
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
      await editEntry(p);
      const checkpoint = await checkpointAfterSave(p);
      if (!mounted.current) return;
      router.replace({
        pathname: "/entry/[id]",
        params: { id: target.id, saved: "edit", checkpoint },
      });
    } catch (e) {
      if (mounted.current) setMessage(failure(e) + " Tap Retry to try again.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <>
      <Card style={ui.accent}>
        <Section icon="receipt-outline" title="Current entry" />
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
        <Text style={styles.balance}>{money(group.effectiveAmount)}</Text>
      </Card>

      <Card>
        <Section icon="create-outline" title="Revised details" />
        <View style={{ gap: 6 }}>
          <TextInput
            prefix="Rs."
            label="New Amount (PKR)"
            accessibilityLabel="New amount (whole rupees)"
            placeholder="0"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            editable={!frozen}
            maxLength={20}
          />
          {submitted && formErrors.amount && (
            <Text accessibilityRole="alert" style={styles.error}>
              {formErrors.amount}
            </Text>
          )}
        </View>

        <View style={{ gap: 6 }}>
          <TextInput
            label="Description (optional)"
            accessibilityLabel="Description"
            placeholder="Item details or transport bilty"
            value={description}
            onChangeText={setDescription}
            editable={!frozen}
            multiline
            maxLength={1000}
            style={{ minHeight: 88, textAlignVertical: "top" }}
          />
          {submitted && formErrors.note && (
            <Text accessibilityRole="alert" style={styles.error}>
              {formErrors.note}
            </Text>
          )}
        </View>

        <View style={{ gap: 6 }}>
          <TextInput
            label="Reason for edit"
            accessibilityLabel="Reason for edit"
            placeholder="Explain what changed and why"
            value={reason}
            onChangeText={setReason}
            editable={!frozen}
            multiline
            maxLength={1000}
            style={{ minHeight: 88, textAlignVertical: "top" }}
          />
          {submitted && formErrors.reason && (
            <Text accessibilityRole="alert" style={styles.error}>
              {formErrors.reason}
            </Text>
          )}
        </View>
      </Card>
      {submitted && formErrors.form && (
        <Text accessibilityRole="alert" style={styles.error}>
          {formErrors.form}
        </Text>
      )}

      {amountValid &&
        (Number(amount) !== group.effectiveAmount ||
          description.trim() !== group.effectiveNote) && (
          <Card style={ui.notice}>
            <Text style={styles.subtitle}>
              {delta === 0
                ? "Customer balance will not change."
                : delta > 0
                  ? `Customer owes ${money(delta)} more.`
                  : `Customer owes ${money(-delta)} less.`}
            </Text>
            <Text style={styles.name}>
              New balance: {balanceLabel(afterBalance)} · {money(Math.abs(afterBalance))}
            </Text>
          </Card>
        )}

      {!!message && <Text style={styles.error}>{message}</Text>}
      <AppButton
        fullWidth
        title={hasRequest ? "Retry Save Edit" : "Review Edit"}
        loading={busy}
        disabled={busy}
        onPress={hasRequest ? save : reviewEntry}
      />

      <Sheet
        visible={review}
        onClose={() => setReview(false)}
        busy={busy}
        title="Confirm edit"
      >
        <Text style={styles.subtitle}>
          {data.customer.name} · Entry #{target.sequence_no}
        </Text>
        <Text style={styles.label}>Amount</Text>
        <Text style={styles.subtitle}>Before: {money(group.effectiveAmount)}</Text>
        <Text style={styles.balance}>{money(Number(amount))}</Text>
        <Text style={styles.label}>Description</Text>
        <Text style={styles.subtitle}>Before: {group.effectiveNote || "—"}</Text>
        <Text style={styles.name}>After: {description.trim() || "—"}</Text>
        <Text style={styles.label}>Reason</Text>
        <Text style={styles.subtitle}>{reason.trim()}</Text>
        <Text style={styles.subtitle}>
          {delta === 0
            ? "Customer balance will not change."
            : delta > 0
              ? `Customer owes ${money(delta)} more.`
              : `Customer owes ${money(-delta)} less.`}
        </Text>
        <View style={styles.rowWrap}>
          <AppButton
            title="Confirm & save edit"
            loading={busy}
            onPress={() => {
              setReview(false);
              save();
            }}
          />
          <AppButton
            title="Go back"
            variant="outline"
            disabled={busy}
            onPress={() => setReview(false)}
          />
        </View>
      </Sheet>
    </>
  );
}
