import { useState, useRef, useContext, useCallback } from "react";
import { FlatList, Alert, View, ImageBackground } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DashboardPanel } from "../../components/book/Panel";
import Header from "../../components/book/Header";
import Actions from "../../components/book/Actions";
import { s } from "../../components/book/styles";
import { EmptyState } from "../../components/ui";
import { LoadState } from "../../components/Screen";
import CustomerCard from "../../components/customers/CustomerCard";
import AddCustomerModal from "../../components/customers/AddCustomerModal";
import { useCustomers } from "../../hooks/useCustomers";

export default function CustomersScreen() {
  const {
    customers,
    search,
    setSearch,
    filteredCustomers,
    totalBalance,
    addCustomer,
    loading,
    error,
    reload,
  } = useCustomers();
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [panel, open] = useContext(DashboardPanel);
  const [target, setTarget] = useState(null);
  function request(c) {
    setTarget(c);
    open("Reminder");
  }
  function add(c) {
    open("");
    router.push({ pathname: "/customer/add-entry", params: { customerId: c.id } });
  }
  function ledger(c) {
    open("");
    router.push({ pathname: "/customer/[id]", params: { id: c.id } });
  }
  const demoLock = useRef(false);
  function confirmDemo() {
    if (!__DEV__ || demoLock.current) return;
    Alert.alert(
      "Add permanent sample records?",
      "Only continue in an empty test account. Do not message the example numbers.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Add samples",
          onPress: async () => {
            if (demoLock.current) return;
            demoLock.current = true;
            try {
              if (__DEV__) await require("../../lib/demo").loadDemo();
              Alert.alert("Sample ledger added");
            } catch {
              Alert.alert(
                "Demo stopped",
                "Use an empty test account. Check for partially saved records before retrying.",
              );
            } finally {
              await reload();
              demoLock.current = false;
            }
          },
        },
      ],
    );
  }
  const [filter, setFilter] = useState("All");
  const visibleCustomers = filteredCustomers.filter(
    (c) =>
      filter === "All" ||
      (filter === "Due"
        ? c.balance > 0
        : filter === "Paid"
          ? c.balance === 0
          : c.balance < 0),
  );
  const totalAdvance = customers.reduce((sum, c) => sum + Math.max(0, -c.balance), 0);

  const disabled = loading || !!error;
  function choose(f) {
    setFilter(f);
    setSearch("");
  }
  return (
    <ImageBackground
      source={require("../../components/book/paper.png")}
      style={s.paper}
      resizeMode="repeat"
      imageStyle={{ opacity: 0.05, width: "100%", height: "100%" }}
    >
      {focused && <StatusBar style="light" />}
      <FlatList
        data={disabled ? [] : visibleCustomers}
        refreshing={loading}
        onRefresh={reload}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
        ListHeaderComponent={
          <Header
            collect={totalBalance}
            pay={totalAdvance}
            search={search}
            setSearch={setSearch}
            filter={filter}
            open={open}
            count={visibleCustomers.length}
            confirmDemo={confirmDemo}
            disabled={disabled}
          />
        }
        renderItem={({ item }) => (
          <CustomerCard
            customer={item}
            onAdd={() => add(item)}
            onRequest={() => request(item)}
            onActions={() => {
              setTarget(item);
              open("Customer actions");
            }}
          />
        )}
        ListEmptyComponent={
          <View style={s.body}>
            {disabled ? (
              <LoadState loading={loading} error={error} retry={reload} />
            ) : (
              <EmptyState
                title={
                  customers.length
                    ? "No customers found"
                    : "Your first customer starts here"
                }
                message={
                  customers.length
                    ? "Try another search or balance filter."
                    : "Add a customer, then record your first sale or payment."
                }
                action={customers.length ? "Clear filters" : "Add Customer"}
                onPress={() => (customers.length ? choose("All") : open("Add Customer"))}
              />
            )}
          </View>
        }
      />
      {panel === "Add Customer" ? (
        <AddCustomerModal
          onClose={() => open("")}
          onAdd={async (...args) => {
            await addCustomer(...args);
            choose("All");
          }}
        />
      ) : (
        !!panel && (
          <Actions
            panel={panel}
            open={open}
            customers={customers}
            collect={totalBalance}
            pay={totalAdvance}
            target={target}
            request={request}
            add={add}
            ledger={ledger}
            filter={filter}
            choose={choose}
            disabled={disabled}
          />
        )
      )}
    </ImageBackground>
  );
}
