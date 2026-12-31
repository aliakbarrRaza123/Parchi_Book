import { Section, ui } from "../../components/book/Surface";
import { checkpointAfterSave, photoDigest } from "../../lib/audit";
import { TopBar, Sheet, SegmentedControl } from "../../components/Controls";
import { dateLabel } from "../../lib/display";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import DateField from "../../components/DateField";
import { Card, Input as TextInput } from "../../components/ui";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { photoFormat } from "../../lib/validation";
import { useCallback, useRef, useState } from "react";
import { Image, Keyboard, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import { decode } from "base64-arraybuffer";
import { supabase } from "../../config/supabase";
import { useAuth } from "../../context/AuthContext";
import { useLoad } from "../../hooks/useLoad";
import { appendEntry, getLedger, failure } from "../../lib/api";
import {
  money,
  today,
  entryErrors,
  ledgerStatus,
  balanceOf,
  balanceLabel,
  settleLedger,
  transactionIndex,
} from "../../lib/ledger";
import Screen, { LoadState } from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";
export default function AddEntry() {
  const { styles, colors } = useTheme();
  const { customerId, correctsId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(
    useCallback(() => getLedger(customerId), [customerId]),
  );
  const [type, setType] = useState("goods"),
    [amount, setAmount] = useState(""),
    [paidNow, setPaidNow] = useState(""),
    [date, setDate] = useState(today()),
    [due, setDue] = useState(""),
    [note, setNote] = useState(""),
    [photo, setPhoto] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const request = useRef(null),
    lock = useRef(false);
  const [hasRequest, setHasRequest] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [review, setReview] = useState(false);
  const [picking, setPicking] = useState(false);
  const pickerLock = useRef(false);
  const mounted = useRef(true);
  useFocusEffect(
    useCallback(() => {
      mounted.current = true;
      setBusy(lock.current);
      setPicking(pickerLock.current);
      return () => {
        mounted.current = false;
      };
    }, []),
  );
  const target = data?.entries.find((entry) => entry.id === correctsId);
  const grouped = data ? transactionIndex(data.entries).groupFor(target) : null;
  const correctionBlocked = Boolean(target && (grouped?.cancelled || target.event_kind));
  const isSale = type === "goods" && !correctsId;
  const paid = isSale ? Number(paidNow || 0) : 0;
  const remaining = Number(amount || 0) - paid;
  const fullCash = isSale && paid > 0 && remaining === 0;
  const saleDue = isSale && !fullCash ? due : "";
  const formErrors = entryErrors({
    type,
    amount,
    paidNow: isSale ? paidNow : "",
    date,
    due: saleDue,
    note,
    correctsId,
  });
  const currentBalance = data ? balanceOf(data.entries) : 0;
  const amountValid = !formErrors.amount && !formErrors.paidNow;
  const afterBalance =
    currentBalance + (type === "goods" ? remaining : -Number(amount || 0));
  const allocation = data ? settleLedger(data.entries) : null;
  const originalGroup = target && allocation?.groups.get(allocation.rootOf.get(target.id));
  const correctionNet = originalGroup
    ? originalGroup.net + (type === "goods" ? 1 : -1) * Number(amount || 0)
    : 0;
  async function pick(camera) {
    if (pickerLock.current || lock.current || request.current) return;
    pickerLock.current = true;
    setPicking(true);
    try {
      if (camera) {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!mounted.current) return;
        if (!p.granted) {
          setMessage("Camera permission was not granted. You can choose a photo instead.");
          return;
        }
      }
      const options = {
        mediaTypes: ["images"],
        base64: false,
        exif: false,
        quality: 1,
        allowsEditing: true,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (!mounted.current) return;
      if (!result.canceled) {
        const a = result.assets[0];
        if (a.fileSize > 5242880) {
          setMessage("Choose a photo of 5 MB or less.");
          return;
        }
        const context = ImageManipulator.manipulate(a.uri);
        if (a.width > 1600) context.resize({ width: 1600 });
        const rendered = await context.renderAsync();
        const jpeg = await rendered.saveAsync({
          compress: 0.7,
          format: SaveFormat.JPEG,
          base64: true,
        });
        if (!mounted.current) return;
        const format = jpeg.base64 && photoFormat(decode(jpeg.base64));
        if (format?.extension !== "jpg") {
          setMessage("Choose a JPEG, PNG or WebP photo smaller than 5 MB.");
          return;
        }
        setPhoto({
          ...jpeg,
          entryId: Crypto.randomUUID(),
          uploadMime: format.mime,
          extension: format.extension,
        });
        setMessage("");
      }
    } catch (e) {
      if (mounted.current) setMessage(failure(e));
    } finally {
      pickerLock.current = false;
      if (mounted.current) setPicking(false);
    }
  }
  async function save() {
    if (lock.current || pickerLock.current) return;
    if (correctsId && !target) return;
    if (correctionBlocked) {
      setMessage("Cancelled entries and edit/cancel records cannot be adjusted here.");
      return;
    }
    setSubmitted(true);
    const problem = Object.keys(formErrors).length > 0;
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
        const id = photo?.entryId ?? Crypto.randomUUID();
        request.current = {
          id,
          customerId,
          correctsId: correctsId || null,
          userId: user.id,
          type,
          amount: Number(amount),
          date,
          due: saleDue || null,
          paidNow: paid,
          note: note.trim(),
          photo,
          path: photo ? `${user.id}/${id}.${photo.extension}` : null,
        };
      }
      const p = request.current;
      // A retry always belongs to the original account and customer.
      if (p.userId !== user.id || p.customerId !== customerId) return;
      if (p.photo && !p.uploaded) {
        const bytes = decode(p.photo.base64);
        p.photoHash = await photoDigest(bytes);
        const { error: uploadError } = await supabase.storage
          .from("parchis")
          .upload(p.path, bytes, {
            contentType: p.photo.uploadMime,
            upsert: false,
          });
        if (uploadError) {
          const { error: existsError } = await supabase.storage
            .from("parchis")
            .createSignedUrl(p.path, 60);
          if (existsError) throw uploadError;
        }
        p.uploaded = true;
      }
      if (!mounted.current) return;
      await appendEntry(p);
      const checkpoint = await checkpointAfterSave(p);
      if (!mounted.current) return;
      router.replace({
        pathname: "/entry/[id]",
        params: { id: p.id, saved: "yes", checkpoint },
      });
    } catch (e) {
      if (mounted.current)
        setMessage(
          failure(e) +
            " Retry sends the same entry safely. If you leave, check the ledger before adding it again.",
        );
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function reviewEntry() {
    setSubmitted(true);
    const problem = Object.keys(formErrors).length > 0;
    if (problem) {
      setMessage("Check the highlighted fields.");
      return;
    }
    setMessage("");
    Keyboard.dismiss();
    setReview(true);
  }
  const frozen = busy || hasRequest || picking;
  return (
    <Screen>
      <Stack.Screen
        options={{
          header: () => (
            <TopBar
              back
              title={correctsId ? "Add Correction" : "Add Entry"}
              subtitle={data?.customer.name}
            />
          ),
        }}
      />
      <LoadState loading={loading} error={error} retry={reload} />
      {data && !loading && !error && (
        <>
          {target ? (
            <>
              <Text style={styles.subtitle}>
                Correcting Entry #{target.sequence_no} · Original {money(target.amount)}.
                Enter only the difference, not the new total. Increase adds to what the
                customer owes; reduce subtracts from it. The original sale’s due date stays
                the same.
              </Text>
              {grouped && (
                <Text style={styles.subtitle}>
                  Latest effective before this adjustment: {money(grouped.effectiveAmount)}{" "}
                  · {ledgerStatus(grouped)}
                </Text>
              )}
              {correctionBlocked && (
                <Text accessibilityRole="alert" style={styles.error}>
                  Cancelled entries and edit/cancel records cannot receive a new adjustment.
                  Use View History to inspect saved records.
                </Text>
              )}
              {!correctionBlocked && grouped?.edited && (
                <Text style={styles.subtitle}>
                  Prefer Edit Entry when changing the saved amount or description directly.
                </Text>
              )}
            </>
          ) : correctsId ? (
            <Text style={styles.error}>Could not find the entry to correct.</Text>
          ) : null}
          <Card>
            <Section
              icon={
                correctsId
                  ? "swap-horizontal-outline"
                  : type === "goods"
                    ? "bag-handle-outline"
                    : "cash-outline"
              }
              title={
                correctsId
                  ? "Adjust balance"
                  : type === "goods"
                    ? "Record a sale"
                    : "Record a payment"
              }
            />
            <SegmentedControl
              options={
                correctsId
                  ? [
                      ["goods", "Increase balance"],
                      ["payment", "Reduce balance"],
                    ]
                  : [
                      ["goods", "Goods", "Udhaar diya"],
                      ["payment", "Payment", "Payment mili"],
                    ]
              }
              value={type}
              onChange={(next) => {
                if (next !== type) {
                  setType(next);
                  setPaidNow("");
                  setAmount("");
                  setDue("");
                  setSubmitted(false);
                  setMessage("");
                }
              }}
              disabled={frozen}
            />
            <View style={{ gap: 6 }}>
              <TextInput
                prefix="Rs."
                label={isSale ? "Total Goods Amount" : "Amount (PKR)"}
                accessibilityLabel="Amount (whole rupees)"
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
            {isSale && (
              <View style={{ gap: 8 }}>
                <TextInput
                  label="Amount Paid Now"
                  prefix="Rs."
                  placeholder="0"
                  keyboardType="numeric"
                  editable={!frozen}
                  value={paidNow}
                  onChangeText={setPaidNow}
                  maxLength={20}
                />
                {!!formErrors.paidNow && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {formErrors.paidNow}
                  </Text>
                )}
                {amountValid && (
                  <View
                    style={{
                      backgroundColor: colors.primaryTint,
                      borderRadius: 12,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text style={styles.label}>
                      {fullCash ? "Paid in full" : paid ? "Partly paid" : "Full credit"}
                    </Text>
                    <Text style={styles.name}>Remaining on sale: {money(remaining)}</Text>
                    <Text style={styles.subtitle}>
                      {balanceLabel(afterBalance)} · {money(Math.abs(afterBalance))}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </Card>
          <Card>
            <Section icon="calendar-outline" title="Date and details" />
            <View style={[styles.rowWrap, { alignItems: "flex-start" }]}>
              <DateField
                label="Date"
                accessibilityLabel="Entry date"
                value={date}
                onChange={setDate}
                max={today()}
                disabled={frozen}
                error={submitted && formErrors.date}
              />
              {isSale && !fullCash && (
                <DateField
                  label="Due Date"
                  accessibilityLabel="Due date (optional)"
                  value={due}
                  onChange={setDue}
                  min={date}
                  optional
                  disabled={frozen}
                  error={submitted && formErrors.due}
                />
              )}
            </View>
            <View style={{ gap: 6 }}>
              <TextInput
                placeholder="Item details or transport bilty"
                label={correctsId ? "Reason for correction" : "Note (optional)"}
                value={note}
                onChangeText={setNote}
                editable={!frozen}
                multiline
                maxLength={1000}
              />
              {submitted && formErrors.note && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {formErrors.note}
                </Text>
              )}
            </View>
          </Card>
          {amountValid && (
            <Card style={ui.notice}>
              <Text style={styles.label}>Customer balance preview</Text>
              <Text style={styles.subtitle}>
                Before: {balanceLabel(currentBalance)} · {money(Math.abs(currentBalance))}
              </Text>
              <Text style={styles.name}>
                After: {balanceLabel(afterBalance)} · {money(Math.abs(afterBalance))}
              </Text>
              {originalGroup && (
                <>
                  <Text style={styles.label}>
                    Original Entry #{originalGroup.entry.sequence_no}
                  </Text>
                  <Text style={styles.subtitle}>
                    Adjusted transaction before: {money(Math.abs(originalGroup.net))}
                    {originalGroup.net >= 0 ? "added to balance" : "deducted from balance"}
                  </Text>
                  <Text style={styles.label}>
                    After this correction: {money(Math.abs(correctionNet))}
                    {correctionNet >= 0 ? "added to balance" : "deducted from balance"}
                  </Text>
                  <Text style={styles.subtitle}>
                    This is the transaction total, not the customer’s unpaid amount. No cash
                    payment is recorded by a correction.
                  </Text>
                </>
              )}
            </Card>
          )}
          <Card>
            <Section title="Parchi Photo" icon="image-outline" />
            <View style={styles.rowWrap}>
              <AppButton
                icon="photo-camera"
                title="Take Photo"
                variant="outline"
                disabled={frozen}
                onPress={() => pick(true)}
              />
              <AppButton
                icon="images-outline"
                title="Choose Photo"
                variant="link"
                disabled={frozen}
                onPress={() => pick(false)}
              />
              {photo && (
                <AppButton
                  title="Remove Photo"
                  variant="outline"
                  disabled={frozen}
                  onPress={() => setPhoto(null)}
                />
              )}
            </View>
            {picking && <Text style={styles.subtitle}>Opening photo picker…</Text>}
            {photo && (
              <View style={styles.row}>
                <Image
                  source={{ uri: photo.uri }}
                  style={{ height: 64, width: 64, borderRadius: 8 }}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{photo.entryId}.jpg</Text>
                  <Text style={styles.subtitle}>Compressed for fast upload</Text>
                </View>
              </View>
            )}
          </Card>
          {!!message && <Text style={styles.error}>{message}</Text>}
          <AppButton
            fullWidth
            title={
              hasRequest ? "Retry Save" : correctsId ? "Save Correction" : "Save Entry"
            }
            loading={busy}
            disabled={picking || correctionBlocked || Boolean(correctsId && !target)}
            onPress={hasRequest ? save : reviewEntry}
          />
        </>
      )}
      <Sheet
        visible={review}
        onClose={() => setReview(false)}
        busy={busy}
        title="Check before saving"
      >
        <Text style={styles.subtitle}>{data?.customer.name}</Text>
        <Text style={styles.balance}>{money(amount)}</Text>
        <Text style={styles.label}>
          {correctsId
            ? `Balance adjustment · ${type === "goods" ? "Increase" : "Reduce"} by ${money(amount)}`
            : type === "goods"
              ? "Goods"
              : "Payment"}
        </Text>
        {isSale && (
          <>
            <Text style={styles.label}>Paid now: {money(paid)}</Text>
            <Text style={styles.label}>Remaining on sale: {money(remaining)}</Text>
            {paid > 0 && (
              <Text style={styles.subtitle}>
                Goods and payment will be saved together. Do not enter this payment again.
              </Text>
            )}
          </>
        )}
        <Text style={styles.subtitle}>
          {dateLabel(date)}
          {saleDue ? ` · Due ${dateLabel(due)}` : ""}
        </Text>
        <Text style={styles.label}>
          Before: {balanceLabel(currentBalance)} · {money(Math.abs(currentBalance))}
        </Text>
        <Text style={styles.label}>
          After: {balanceLabel(afterBalance)} · {money(Math.abs(afterBalance))}
        </Text>
        <Text style={styles.subtitle}>
          {photo ? "Photo attached" : "No photo attached"}. This entry will be permanent.
        </Text>
        <View style={styles.rowWrap}>
          <AppButton
            title="Confirm & save"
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
    </Screen>
  );
}
