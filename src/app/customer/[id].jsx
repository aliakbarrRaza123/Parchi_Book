import { Paper, Emerald, ui } from "../../components/book/Surface";
import { TopBar, Icon, ListRow } from "../../components/Controls";
import { customerLabel, dateLabel } from "../../lib/display";
import { Stack, useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback, useState } from "react";
import { useWindowDimensions, FlatList, Text, View, Linking } from "react-native";
import { Badge, EmptyState } from "../../components/ui";
import { useLoad } from "../../hooks/useLoad";
import { getLedger } from "../../lib/api";
import {
  balanceOf,
  ledgerStatus,
  money,
  settleLedger,
  transactionIndex,
  whatsappUrl,
} from "../../lib/ledger";
import AppButton from "../../components/AppButton";
import { LoadState } from "../../components/Screen";
import { useTheme } from "../../constants/styles";

export default function Ledger() {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 350 || fontScale > 1.2;
  const router = useRouter();
  const { colors, styles, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const { data, loading, error, reload } = useLoad(useCallback(() => getLedger(id), [id]));
  const [filter, setFilter] = useState("All entries");
  const [message, setMessage] = useState("");
  if (!data || loading || error)
    return (
      <View style={[styles.screen, styles.content]}>
        <LoadState loading={loading} error={error} retry={reload} />
      </View>
    );

  const balance = balanceOf(data.entries);
  const tx = transactionIndex(data.entries);
  const allocation = settleLedger(data.entries);
  const allGroups = [...tx.groups.values()].sort(
    (a, b) => a.original.sequence_no - b.original.sequence_no,
  );
  const rows =
    filter === "Overdue"
      ? allocation.overdue.map((group) => tx.groupFor(group.entry)).filter(Boolean)
      : filter === "Due today"
        ? allocation.dueToday.map((group) => tx.groupFor(group.entry)).filter(Boolean)
        : filter === "Cancelled"
          ? allGroups.filter((group) => group.cancelled)
          : allGroups;
  const overdueTotal = allocation.overdue.reduce((sum, group) => sum + group.remaining, 0);
  async function remind() {
    try {
      await Linking.openURL(
        whatsappUrl(
          data.customer.phone,
          `Parchi Book reminder\nCustomer: ${data.customer.name}\nCurrent amount to pay: ${money(balance)}\n${overdueTotal ? `Of this, overdue: ${money(overdueTotal)}\n` : ""}Please contact us regarding payment.`,
        ),
      );
    } catch {
      setMessage("Could not open WhatsApp. Please try again.");
    }
  }
  const due = allocation.obligations
    .filter((g) => g.remaining > 0 && g.due)
    .map((g) => g.due)
    .sort()[0];
  // Running balance is calculated once per effective transaction, never per hidden
  // correction row, so adjustments are not presented or counted as new transactions.
  const balances = new Map();
  let running = 0;
  for (const group of allGroups) {
    running += group.net;
    balances.set(group.id, running);
  }
  const add = () =>
    router.push({ pathname: "/customer/add-entry", params: { customerId: id } });
  return (
    <Paper>
      <Stack.Screen
        options={{
          header: () => (
            <TopBar
              back
              title={data.customer.name}
              subtitle={customerLabel(data.customer)}
            />
          ),
        }}
      />
      <FlatList
        ListHeaderComponentStyle={{ marginBottom: 12 }}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          { gap: 0, paddingBottom: insets.bottom + 24 },
        ]}
        data={rows}
        keyExtractor={(group) => group.id}
        refreshing={loading}
        onRefresh={reload}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <Emerald style={ui.summary}>
              <View style={styles.sectionRow}>
                <View style={styles.row}>
                  <Icon name="wallet-outline" color="white" />
                  <Text style={ui.white}>Current Balance</Text>
                </View>
                {!!due && <Text style={ui.muted}>Due {dateLabel(due)}</Text>}
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={ui.value}>
                {money(Math.abs(balance))}
              </Text>
              <Text style={ui.muted}>
                {balance < 0 ? "Customer advance" : balance ? "You will get" : "Settled"}
              </Text>
              {overdueTotal > 0 && (
                <Text style={[ui.white, { color: "#FFE1BC" }]}>
                  Overdue {money(overdueTotal)}
                </Text>
              )}
              <View style={[styles.rowWrap, ui.line]}>
                <AppButton title="Add Entry" icon="add" variant="secondary" onPress={add} />
                {balance > 0 && (
                  <AppButton
                    title="Send Reminder"
                    icon="send"
                    variant="secondary"
                    onPress={remind}
                  />
                )}
              </View>
            </Emerald>
            <View style={styles.rowWrap}>
              {["All entries", "Overdue", "Due today", "Cancelled"].map((value) => (
                <AppButton
                  compact
                  key={value}
                  title={value}
                  variant={filter === value ? "primary" : "outline"}
                  onPress={() => setFilter(value)}
                />
              ))}
            </View>
            <View style={styles.sectionRow}>
              <Text style={styles.name}>Entries</Text>
              <Text style={styles.subtitle}>
                {rows.length} {rows.length === 1 ? "transaction" : "transactions"}
              </Text>
            </View>
            {!!message && (
              <Text accessibilityRole="alert" style={styles.error}>
                {message}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            action={filter === "All entries" ? "Add Entry" : "Show all entries"}
            onPress={filter === "All entries" ? add : () => setFilter("All entries")}
            title={
              filter === "Overdue"
                ? "No overdue payments"
                : filter === "Due today"
                  ? "Nothing due today"
                  : filter === "Cancelled"
                    ? "No cancelled entries"
                    : "No entries yet"
            }
            message={
              filter === "All entries"
                ? "Tap Add Entry to record the first sale or payment."
                : filter === "Cancelled"
                  ? "Cancelled entries stay saved and appear here."
                  : "Choose All entries to see the full history."
            }
          />
        }
        renderItem={({ item: group }) => {
          const original = group.original;
          const linkedPayment = allocation.paymentsBySale.get(original.id) || null;
          const linkedPaymentGroup = linkedPayment ? tx.groupFor(linkedPayment) : null;
          const saleEntry = original.sale_id ? tx.byId.get(original.sale_id) : null;
          const effectiveType = group.cancelled
            ? original.type
            : group.net > 0
              ? "goods"
              : group.net < 0
                ? "payment"
                : original.type;
          const goods = effectiveType === "goods";
          const allocationGroup = allocation.groups.get(group.id);
          const status = ledgerStatus(group);
          const displayBalance = linkedPaymentGroup
            ? (balances.get(linkedPaymentGroup.id) ?? balances.get(group.id))
            : balances.get(group.id);
          const balanceLabelText = linkedPayment ? "After sale" : "Balance";
          const adjustmentCount = group.timeline.length - 1;
          return (
            <ListRow
              accessibilityLabel={`${status === "Active" ? "" : status + " "}${goods ? "Goods" : "Payment"} entry #${original.sequence_no}, effective ${money(group.effectiveAmount)}`}
              accessibilityHint="Open entry details and history"
              onPress={() =>
                router.push({ pathname: "/entry/[id]", params: { id: original.id } })
              }
            >
              <View style={{ flex: compact ? undefined : 1, gap: 5 }}>
                <View style={styles.rowWrap}>
                  <Badge
                    tone={goods ? "goods" : "paid"}
                    label={(goods ? "Goods #" : "Payment #") + original.sequence_no}
                  />
                  {group.cancelled ? (
                    <Badge label="Cancelled" tone="cancelled" />
                  ) : (
                    group.edited && <Badge label="Edited" tone="edited" />
                  )}
                  <Text style={styles.subtitle}>{dateLabel(original.entry_date)}</Text>
                  {!!original.photo_path && <Icon name="photo-camera" size={17} />}
                </View>
                {linkedPayment && (
                  <Text style={styles.subtitle}>
                    Paid now{" "}
                    {money(linkedPaymentGroup?.effectiveAmount ?? linkedPayment.amount)}
                    {linkedPaymentGroup?.cancelled
                      ? " (Cancelled)"
                      : linkedPaymentGroup?.edited
                        ? " (Edited)"
                        : ""}{" "}
                    · #{linkedPayment.sequence_no}
                  </Text>
                )}
                {saleEntry && (
                  <Text style={styles.subtitle}>For Goods #{saleEntry.sequence_no}</Text>
                )}
                {!!group.effectiveNote &&
                  !(saleEntry && group.effectiveNote === "Paid at sale") && (
                    <Text numberOfLines={2} style={styles.subtitle}>
                      {group.effectiveNote}
                    </Text>
                  )}
                {!group.cancelled && allocationGroup?.net > 0 && (
                  <Text style={styles.subtitle}>
                    {allocationGroup.overdue
                      ? "Overdue"
                      : allocationGroup.dueToday
                        ? "Due today"
                        : allocationGroup.remaining
                          ? "Remaining"
                          : "Paid"}{" "}
                    {allocationGroup.remaining ? money(allocationGroup.remaining) : ""}
                  </Text>
                )}
              </View>
              <View style={{ maxWidth: compact ? "100%" : "46%", alignItems: "flex-end" }}>
                <Text
                  style={[
                    typography.titleMd,
                    {
                      color: group.cancelled
                        ? colors.muted
                        : goods
                          ? colors.onSurface
                          : colors.success,
                    },
                  ]}
                >
                  {group.effectiveAmount === 0
                    ? money(0)
                    : `${goods ? "+" : "-"} ${money(group.effectiveAmount)}`}
                </Text>
                {adjustmentCount > 0 &&
                  Number(original.amount) !== group.effectiveAmount && (
                    <Text style={styles.subtitle}>Original {money(original.amount)}</Text>
                  )}
                <Text style={styles.subtitle}>
                  {balanceLabelText}: {money(displayBalance)}
                </Text>
              </View>
            </ListRow>
          );
        }}
      />
    </Paper>
  );
}
