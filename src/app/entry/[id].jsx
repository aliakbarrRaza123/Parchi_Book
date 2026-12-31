import { Section, ui } from "../../components/book/Surface";
import { TopBar, MonoChip, Icon } from "../../components/Controls";
import { dateLabel, timestampLabel } from "../../lib/display";
import {
  balanceLabel,
  balanceOf,
  money,
  whatsappUrl,
  receiptText,
  settleLedger,
  transactionIndex,
} from "../../lib/ledger";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Modal, Snackbar, Badge } from "../../components/ui";
import { useCallback, useRef, useState } from "react";
import { Pressable, Image, Linking, Text, View } from "react-native";
import { useLoad } from "../../hooks/useLoad";
import { getDetail, failure } from "../../lib/api";
import { supabase } from "../../config/supabase";
import Screen, { LoadState } from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";

export default function Detail() {
  const { styles, colors } = useTheme();
  const { id, saved, checkpoint } = useLocalSearchParams();
  const { data, loading, error, reload } = useLoad(useCallback(() => getDetail(id), [id]));
  const [photo, setPhoto] = useState(null),
    [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const generation = useRef(0);
  const photoLock = useRef(false);
  useFocusEffect(
    useCallback(() => {
      setPhoto(null);
      setPhotoBusy(false);
      photoLock.current = false;
      setMessage(id ? "" : "This entry is unavailable.");
      return () => {
        generation.current++;
        setExpanded(false);
        setPhoto(null);
      };
    }, [id]),
  );
  async function showPhoto() {
    if (photoLock.current) return;
    photoLock.current = true;
    setPhotoBusy(true);
    const ticket = ++generation.current;
    try {
      const { data: link, error: e } = await supabase.storage
        .from("parchis")
        .createSignedUrl(data.entry.photo_path, 300);
      if (e) throw e;
      if (ticket === generation.current) setPhoto(link.signedUrl);
    } catch (e) {
      if (ticket === generation.current) setMessage(failure(e));
    } finally {
      if (ticket === generation.current) {
        setPhotoBusy(false);
        photoLock.current = false;
      }
    }
  }
  async function receipt(includeHash = false) {
    try {
      await Linking.openURL(
        whatsappUrl(
          data.customer.phone,
          receiptText(data.customer, data.entry, data.entries, includeHash),
        ),
      );
    } catch {
      setMessage("Could not open WhatsApp. Please try again.");
    }
  }

  const e = data?.entry;
  const tx = data ? transactionIndex(data.entries) : null;
  const group = tx ? tx.groupFor(e) : null;
  const original = group?.original ?? e;
  const allocation = data ? settleLedger(data.entries) : null;
  const currentBalance = data ? balanceOf(data.entries) : 0;
  const isOriginal = Boolean(e && original && e.id === original.id);
  const rawItem = group?.timeline.find((item) => item.id === e?.id) ?? null;
  const effectiveType = group
    ? group.cancelled
      ? original.type
      : group.net > 0
        ? "goods"
        : group.net < 0
          ? "payment"
          : original.type
    : null;
  let saleRow = null;
  let paymentRow = null;
  if (original && allocation && tx) {
    if (original.sale_id) {
      saleRow = tx.byId.get(original.sale_id) ?? null;
      paymentRow = original;
    } else if (original.type === "goods") {
      const linked = allocation.paymentsBySale.get(original.id);
      if (linked) {
        saleRow = original;
        paymentRow = linked;
      }
    }
  }
  const saleGroup = saleRow ? tx.groupFor(saleRow) : null;
  const paymentGroup = paymentRow ? tx.groupFor(paymentRow) : null;
  const linked = Boolean(saleGroup && paymentGroup);
  const linkedOther = linked ? (original.id === saleRow.id ? paymentRow : saleRow) : null;
  const linkedOtherLabel = original?.id === saleRow?.id ? "Payment" : "Goods";
  const savedPrefix =
    saved === "edit"
      ? "Edit saved."
      : saved === "cancel"
        ? "Cancellation saved."
        : "Entry saved.";
  const kindLabel =
    rawItem?.kind === "edit"
      ? "Edit record"
      : rawItem?.kind === "cancel"
        ? "Cancellation record"
        : "Correction record";

  return (
    <Screen>
      <Stack.Screen
        options={{
          header: () => (
            <TopBar
              back
              title={
                e ? (isOriginal ? "Entry #" : "Record #") + e.sequence_no : "Entry Detail"
              }
              subtitle={data?.customer.name}
            />
          ),
        }}
      />
      <LoadState loading={loading} error={error} retry={reload} />
      {data && !loading && !error && !group && (
        <View style={styles.card}>
          <Text style={styles.error}>Could not find this entry in the ledger.</Text>
          <AppButton
            title="Back to Ledger"
            variant="outline"
            href={{ pathname: "/customer/[id]", params: { id: data.customer.id } }}
          />
        </View>
      )}
      {data && !loading && !error && group && (
        <>
          {saved === "yes" || saved === "edit" || saved === "cancel" ? (
            <Snackbar
              message={
                checkpoint === "pending"
                  ? `${savedPrefix} Verification pending. Open Integrity Check. Do not save again.`
                  : `${savedPrefix} Device checkpoint updated.`
              }
            />
          ) : null}
          <View style={[styles.card, ui.accent]}>
            <Section icon="receipt-outline" title="Parchi receipt" />
            <View style={styles.rowWrap}>
              <Badge
                label={effectiveType === "goods" ? "Goods" : "Payment"}
                tone={effectiveType === "goods" ? "goods" : "paid"}
              />
              {group.cancelled ? (
                <Badge label="Cancelled" tone="cancelled" />
              ) : (
                group.edited && <Badge label="Edited" tone="edited" />
              )}
              <Text style={styles.subtitle}>{dateLabel(original.entry_date)}</Text>
            </View>
            <Text style={styles.balance}>{money(group.effectiveAmount)}</Text>
            <View style={ui.tear} />
            {group.edited && Number(original.amount) !== group.effectiveAmount && (
              <Text style={styles.subtitle}>
                Original recorded amount: {money(original.amount)}
              </Text>
            )}
            {linked && (
              <>
                <Text style={styles.label}>
                  Goods total: {money(saleGroup.effectiveAmount)}
                  {saleGroup.cancelled
                    ? " (Cancelled)"
                    : saleGroup.edited
                      ? " (Edited)"
                      : ""}
                </Text>
                <Text style={styles.label}>
                  Paid now: {money(paymentGroup.effectiveAmount)}
                  {paymentGroup.cancelled
                    ? " (Cancelled)"
                    : paymentGroup.edited
                      ? " (Edited)"
                      : ""}
                </Text>
                <Text style={styles.name}>
                  Remaining on sale:{" "}
                  {money(saleGroup.effectiveAmount - paymentGroup.effectiveAmount)}
                </Text>
                {linkedOther && (
                  <AppButton
                    variant="outline"
                    title={`Open ${linkedOtherLabel} #${linkedOther.sequence_no}`}
                    href={{ pathname: "/entry/[id]", params: { id: linkedOther.id } }}
                  />
                )}
              </>
            )}
            <View style={styles.sectionRow}>
              <View>
                <Text style={styles.subtitle}>Due Date</Text>
                <Text style={styles.label}>
                  {dateLabel((linked ? saleRow : original).due_date)}
                </Text>
              </View>
              <View>
                <Text style={styles.subtitle}>Current Balance</Text>
                <Text style={styles.label}>
                  {balanceLabel(currentBalance)} · {money(Math.abs(currentBalance))}
                </Text>
              </View>
            </View>
            <Text style={styles.label}>Description</Text>
            <Text style={styles.subtitle}>{group.effectiveNote || "—"}</Text>
          </View>

          {!isOriginal && rawItem && (
            <View style={styles.card}>
              <Text style={styles.label}>
                {kindLabel} · {timestampLabel(e.created_at)}
              </Text>
              <Text style={styles.name}>
                {money(rawItem.beforeAmount)} → {money(rawItem.afterAmount)}
              </Text>
              <Text style={styles.subtitle}>Reason: {rawItem.reason || "—"}</Text>
              <AppButton
                title={`Open Original Entry #${original.sequence_no}`}
                variant="outline"
                href={{ pathname: "/entry/[id]", params: { id: original.id } }}
              />
            </View>
          )}

          {e.photo_path && (
            <View style={styles.card}>
              <Text style={styles.label}>Parchi Photo</Text>
              {photo ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View Parchi Photo"
                  onPress={() => setExpanded(true)}
                >
                  <Image
                    source={{ uri: photo }}
                    style={{ height: 192, borderRadius: 12 }}
                    resizeMode="contain"
                    onError={() => {
                      setPhoto(null);
                      setMessage("Could not load photo. Please retry.");
                    }}
                  />
                </Pressable>
              ) : (
                <AppButton
                  title="View Parchi Photo"
                  variant="outline"
                  onPress={showPhoto}
                  loading={photoBusy}
                />
              )}
            </View>
          )}

          <AppButton
            fullWidth
            title="Send Receipt on WhatsApp"
            accessibilityLabel="Send Receipt"
            icon="send"
            onPress={() => receipt(true)}
          />

          <View style={styles.rowWrap}>
            <AppButton
              title="Back to Ledger"
              variant="outline"
              href={{ pathname: "/customer/[id]", params: { id: original.customer_id } }}
            />
            <AppButton
              title="View History"
              icon="history"
              variant="outline"
              href={{ pathname: "/entry/history", params: { id: original.id } }}
            />
            {!group.cancelled && (
              <AppButton
                title="Edit Entry"
                icon="edit"
                variant="outline"
                href={{ pathname: "/entry/edit", params: { id: original.id } }}
              />
            )}
            {!group.cancelled && (
              <AppButton
                title="Cancel Entry"
                icon="cancel"
                variant="warning"
                href={{ pathname: "/entry/cancel", params: { id: original.id } }}
              />
            )}
          </View>
          <View style={[styles.card, { backgroundColor: colors.primaryTint }]}>
            <View style={styles.row}>
              <Icon name="verified-user" />
              <Text style={styles.label}>Hash Chain Record</Text>
            </View>
            <Text style={styles.subtitle}>
              {e.hash_version === 4
                ? "V4 · Edit / cancel event"
                : e.hash_version === 3
                  ? "V3 · Full record"
                  : e.sale_id
                    ? "V2 · Linked payment"
                    : "V1 · Legacy record"}
            </Text>
            {e.photo_sha256 && (
              <>
                <Text style={styles.subtitle}>Photo SHA-256</Text>
                <MonoChip>{e.photo_sha256}</MonoChip>
              </>
            )}
            <Text style={styles.subtitle}>Entry Hash (SHA-256)</Text>
            <MonoChip>{e.hash}</MonoChip>
            <Text style={styles.subtitle}>Previous Hash</Text>
            <MonoChip>{e.prev_hash}</MonoChip>
          </View>

          {!!message && <Text style={styles.error}>{message}</Text>}
        </>
      )}
      <Modal visible={!!photo && expanded} onRequestClose={() => setExpanded(false)}>
        <View style={{ flex: 1, backgroundColor: "#111", padding: 20 }}>
          <AppButton title="Close Photo" onPress={() => setExpanded(false)} />
          {photo && (
            <Image
              source={{ uri: photo }}
              style={{ flex: 1 }}
              resizeMode="contain"
              onError={() => {
                setPhoto(null);
                setMessage("Photo could not load. Tap View Parchi Photo to try again.");
              }}
            />
          )}
        </View>
      </Modal>
    </Screen>
  );
}
