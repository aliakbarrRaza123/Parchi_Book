import { useState } from "react";
import { DashboardPanel } from "../../components/book/Panel";
import { Pressable, Text, View, StyleSheet, useWindowDimensions } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountBar } from "../../components/book/AccountBar";

function BookTabs({ state, open }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  function tab(name, label, icon) {
    const selected = state.routes[state.index].name === name;
    const color = selected ? "#0F5132" : "#6B7280";
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        style={s.tab}
        onPress={() => {
          if (!selected) router.navigate("/" + name);
        }}
      >
        <Ionicons name={icon} color={color} size={23} />
        <Text style={[s.label, { color }]}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={[s.bar, { paddingBottom: bottom + 8 }]}>
      {tab("customers", "Customers", "people-outline")}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New Parchi"
        style={s.center}
        onPress={() => {
          if (state.routes[state.index].name !== "customers") router.navigate("/customers");
          open("Add Parchi");
        }}
      >
        <View style={s.plus}>
          <Ionicons name="add" size={32} color="white" />
        </View>
        <Text style={s.label}>New Parchi</Text>
      </Pressable>
      {tab(
        "integrity-check",
        width / fontScale < 350 ? "Integrity" : "Integrity Check",
        "shield-checkmark-outline",
      )}
    </View>
  );
}
export default function TabsLayout() {
  const panel = useState("");
  return (
    <DashboardPanel.Provider value={panel}>
      <Tabs
        tabBar={(props) => <BookTabs open={panel[1]} {...props} />}
        screenOptions={{ header: ({ options }) => <AccountBar title={options.title} /> }}
      >
        <Tabs.Screen
          name="customers"
          options={{ title: "Customers", headerShown: false }}
        />
        <Tabs.Screen name="integrity-check" options={{ title: "Integrity Check" }} />
      </Tabs>
    </DashboardPanel.Provider>
  );
}
const s = StyleSheet.create({
  bar: {
    backgroundColor: "#FFFFFF",
    borderTopColor: "#E6E4DF",
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingTop: 9,
  },
  tab: { flex: 1, alignItems: "center", gap: 4, minHeight: 44, justifyContent: "flex-end" },
  center: { alignItems: "center", gap: 3, marginTop: -31, width: "30%" },
  plus: {
    backgroundColor: "#198754",
    borderRadius: 30,
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "white",
  },
  label: {
    fontFamily: "DMSans_600SemiBold",
    fontSize: 12,
    color: "#0F5132",
    textAlign: "center",
  },
});
