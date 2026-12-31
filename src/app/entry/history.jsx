import { Section, ui } from "../../components/book/Surface";
import { TopBar } from "../../components/Controls";
import { Badge, Card } from "../../components/ui";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../context/AuthContext";
import { useLoad } from "../../hooks/useLoad";
import { getDetail } from "../../lib/api";
import { timestampLabel } from "../../lib/display";
import { money, transactionIndex } from "../../lib/ledger";
import Screen, { LoadState } from "../../components/Screen";
import AppButton from "../../components/AppButton";
import { useTheme } from "../../constants/styles";

const KIND = {
  original: { label: "Original", tone: "info" },
  correction: { label: "Correction", tone: "edited" },
  edit: { label: "Edit", tone: "edited" },
  cancel: { label: "Cancelled", tone: "cancelled" },
};

function userLabel(userId, currentUserId) {
  if (!userId) return "Unknown user";
  return userId === currentUserId ? "You" : "Another user";
}

export default function EntryHistory() {
  const { styles } = useTheme();
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(useCallback(() => getDetail(id), [id]));
  const tx = data ? transactionIndex(data.entries) : null;
  const group = tx ? tx.groupFor(data.entry) : null;
  const target = group?.original ?? null;
  const effectiveType = group
    ? group.cancelled
      ? target.type
      : group.net > 0
        ? "goods"
        : group.net < 0
          ? "payment"
          : target.type
    : null;

  return (
    <Screen>
      <Stack.Screen
        options={{
          header: () => (
            <TopBar
              back
              title="Entry History"
              subtitle={
                data
                  ? `${data.customer.name} · Entry #${target?.sequence_no ?? ""}`
                  : "Entry History"
              }
            />
          ),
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
          ) : (
            <>
              <Card style={ui.accent}>
                <Section icon="time-outline" title="Current entry" />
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
                </View>
                <Text style={styles.name}>
                  Entry #{target.sequence_no} · {money(group.effectiveAmount)}
                </Text>
                {!!group.effectiveNote && (
                  <Text style={styles.subtitle}>{group.effectiveNote}</Text>
                )}
              </Card>

              <Text style={styles.name}>Activity ({group.timeline.length})</Text>
              {group.timeline.map((item) => {
                const kind = KIND[item.kind] || KIND.correction;
                const amountChanged = item.beforeAmount !== item.afterAmount;
                const noteChanged = item.beforeNote !== item.afterNote;
                return (
                  <Card
                    key={item.id}
                    style={item.kind === "cancel" ? ui.warning : undefined}
                  >
                    <View style={styles.sectionRow}>
                      <Badge label={kind.label} tone={kind.tone} />
                      <Text style={styles.subtitle}>{timestampLabel(item.timestamp)}</Text>
                    </View>
                    {item.kind === "original" ? (
                      <>
                        <Text style={styles.name}>{money(item.afterAmount)}</Text>
                        {!!item.afterNote && (
                          <Text style={styles.subtitle}>{item.afterNote}</Text>
                        )}
                      </>
                    ) : (
                      <>
                        {item.kind === "cancel" ? (
                          <Text style={styles.name}>
                            {money(item.beforeAmount)} → Cancelled
                          </Text>
                        ) : (
                          amountChanged && (
                            <Text style={styles.name}>
                              {money(item.beforeAmount)} → {money(item.afterAmount)}
                            </Text>
                          )
                        )}
                        {noteChanged && (
                          <Text style={styles.subtitle}>
                            Description: {item.beforeNote || "—"} → {item.afterNote || "—"}
                          </Text>
                        )}
                        <Text style={styles.subtitle}>Reason: {item.reason || "—"}</Text>
                      </>
                    )}
                    <Text style={styles.subtitle}>
                      By {userLabel(item.userId, user.id)}
                    </Text>
                  </Card>
                );
              })}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
