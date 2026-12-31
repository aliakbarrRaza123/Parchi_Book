import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { money } from "../../lib/ledger";
import { timestampLabel } from "../../lib/display";
import { s, green, muted } from "../book/styles";

export default function CustomerCard({ customer: c, onRequest, onActions, onAdd }) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const hasDue = c.balance > 0;
  const color = hasDue ? "#16A34A" : c.balance < 0 ? "#DC2626" : muted;
  const status = hasDue ? "You will get" : c.balance < 0 ? "You will give" : "Settled";
  const receipt = c.match || c.latest;
  const detail = () => router.push({ pathname: "/entry/[id]", params: { id: receipt.id } });
  const ledger = () => router.push({ pathname: "/customer/[id]", params: { id: c.id } });
  const value = money(Math.abs(c.balance));
  const stack = width / fontScale < 315 || value.length > 16;
  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={c.name + ", " + status + ", " + value + ". Open ledger."}
        accessibilityHint="Long press for customer actions"
        onPress={ledger}
        onLongPress={onActions}
        style={[s.spread, stack && s.stack]}
      >
        <View style={!stack && s.flex}>
          <Text style={s.name}>{c.name}</Text>
          <Text style={s.meta}>
            {receipt ? timestampLabel(receipt.created_at) : "No entries yet"}
          </Text>
        </View>
        <View style={[s.right, stack && s.stack]}>
          <Text style={[s.status, { color }]}>{status}</Text>
          <Text style={s.amount}>{value}</Text>
        </View>
      </Pressable>
      <View style={s.rule} />
      <View style={[s.spread, s.wrap]}>
        <Pressable
          onPress={receipt ? detail : ledger}
          accessibilityRole="button"
          hitSlop={5}
          style={s.badge}
        >
          <Ionicons
            name={receipt ? "receipt-outline" : "storefront-outline"}
            size={14}
            color="#475569"
          />
          <Text style={s.badgeText}>
            {receipt ? "Parchi #" + receipt.sequence_no : "Shop #" + c.shopNo}
          </Text>
        </Pressable>
        <Pressable
          style={s.outline}
          hitSlop={4}
          accessibilityRole="button"
          onPress={hasDue ? onRequest : receipt ? detail : onAdd}
        >
          <Ionicons
            name={
              hasDue
                ? "notifications-outline"
                : receipt
                  ? "document-text-outline"
                  : "add-outline"
            }
            size={15}
            color={green}
          />
          <Text style={s.link}>
            {hasDue ? "Remind" : receipt ? "View Receipt" : "Add Parchi"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
