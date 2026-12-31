import { View, Text, TextInput, Pressable, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountBar } from "./AccountBar";
import { money } from "../../lib/ledger";
import { s, green, muted } from "./styles";

const actions = [
  ["Add Parchi", "add-circle-outline"],
  ["Send Request", "paper-plane-outline"],
  ["Download PDF", "download-outline"],
  ["View Reports", "bar-chart-outline"],
];
function Metric({ pay, value }) {
  const color = pay ? "#FFD0AC" : "#B5FFD2";
  return (
    <View style={[s.flex, pay && s.split]}>
      <View style={s.row}>
        <Ionicons
          name={pay ? "arrow-up-outline" : "arrow-down-outline"}
          size={14}
          color={color}
        />
        <Text style={[s.metricLabel, { color }]}>{pay ? "To Pay" : "To Collect"}</Text>
      </View>
      <Text style={s.metric} numberOfLines={1} adjustsFontSizeToFit>
        {value == null ? "—" : money(value)}
      </Text>
    </View>
  );
}
export default function Header({
  collect,
  pay,
  search,
  setSearch,
  filter,
  open,
  confirmDemo,
  count,
  disabled,
}) {
  const { width, fontScale } = useWindowDimensions();
  const grid = width / fontScale < 380;
  const vertical = !grid && width / fontScale < 590;
  const { top } = useSafeAreaInsets();
  return (
    <>
      <LinearGradient
        colors={["#0F5132", "#198754"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[s.hero, { paddingTop: top + 14 }]}
      >
        <View style={s.spread}>
          <View style={[s.row, s.flex]}>
            <Ionicons name="receipt-outline" size={25} color="white" />
            <Text style={[s.brand, { flexShrink: 1 }]}>Parchi Book</Text>
          </View>
          <View style={[s.row, { gap: 21 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              hitSlop={8}
              onPress={() => open("Notifications")}
            >
              <Ionicons name="notifications-outline" color="white" size={24} />
            </Pressable>
            <AccountBar compact />
          </View>
        </View>
        <View style={s.glass}>
          <Text onLongPress={__DEV__ ? confirmDemo : undefined} style={s.totalLabel}>
            Total Balance
          </Text>
          <Text style={s.total} numberOfLines={1} adjustsFontSizeToFit>
            {disabled ? "—" : money(collect - pay)}
          </Text>
          <View
            style={[
              s.metricRow,
              width / fontScale < 280 && { flexDirection: "column", alignItems: "stretch" },
            ]}
          >
            <Metric value={disabled ? null : collect} />
            <Metric pay value={disabled ? null : pay} />
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {actions.map(([label, icon]) => (
            <Pressable
              key={label}
              disabled={disabled}
              accessibilityRole="button"
              onPress={() => open(label)}
              style={({ pressed }) => [
                s.action,
                {
                  flexBasis: grid ? "46%" : "22%",
                  flexDirection: vertical ? "column" : "row",
                  paddingHorizontal: vertical ? 1 : 6,
                  paddingVertical: vertical ? 9 : 7,
                  gap: vertical ? 4 : 6,
                  flexGrow: 1,
                  opacity: pressed || disabled ? 0.72 : 1,
                },
              ]}
            >
              <Ionicons name={icon} color={green} size={vertical ? 20 : 17} />
              <Text
                style={[
                  s.link,
                  { fontSize: vertical ? 11 : 12, flexShrink: 1, textAlign: "center" },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </LinearGradient>
      <View style={s.body}>
        <View style={s.search}>
          <Ionicons name="search-outline" size={20} color={muted} />
          <TextInput
            accessibilityLabel="Search customer or bill number"
            placeholder="Search customer or bill number..."
            placeholderTextColor={muted}
            value={search}
            onChangeText={setSearch}
            style={[s.input, width < 370 && { fontSize: 12 }]}
            autoCorrect={false}
            returnKeyType="search"
          />
          {!!search && (
            <Pressable
              accessibilityLabel="Clear search"
              accessibilityRole="button"
              hitSlop={6}
              onPress={() => setSearch("")}
            >
              <Ionicons name="close-circle-outline" size={20} color={muted} />
            </Pressable>
          )}
          <Pressable
            accessibilityLabel="Filter balances"
            accessibilityRole="button"
            style={s.icon}
            onPress={() => open("Filter balances")}
          >
            <Ionicons name="options-outline" size={22} color={green} />
          </Pressable>
        </View>
        <View style={s.section}>
          <Text style={s.heading}>
            {filter === "All" ? "Customers" : filter + " customers"}
            {disabled ? "" : " (" + count + ")"}
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            style={s.row}
            onPress={() => open("Add Customer")}
          >
            <Ionicons name="person-add-outline" size={17} color={green} />
            <Text style={s.link}>Add Customer</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}
