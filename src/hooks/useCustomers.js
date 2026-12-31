import { checkpointAfterSave } from "../lib/audit";
import { useAuth } from "../context/AuthContext";
import { Alert } from "react-native";
import { cleanText, normalizePhone } from "../lib/validation";
import { useState } from "react";
import * as Crypto from "expo-crypto";
import { useLoad } from "./useLoad";
import { getCustomers } from "../lib/api";
import { supabase } from "../config/supabase";
export function useCustomers() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(getCustomers);
  const [search, setSearch] = useState("");
  const customers = data || [];
  const q = search.trim().toLowerCase();
  const number = q.replace(/^(?:parchi|bill)?\s*#?\s*/, "");
  const filteredCustomers = customers.flatMap((c) => {
    if (!q) return [c];
    const bill = c.bills.find((b) => String(b.sequence_no) === number);
    if (bill) return [{ ...c, match: bill }];
    return `${c.name} ${c.shopNo} ${c.phone}`.toLowerCase().includes(q) ? [c] : [];
  });
  async function addCustomer(name, shopNo, phone, id) {
    const row = {
      id: id || Crypto.randomUUID(),
      name: cleanText(name),
      shop_no: cleanText(shopNo),
      phone: normalizePhone(phone),
    };
    const { error: saveError } = await supabase.from("customers").insert(row);
    if (saveError) {
      // Retry an uncertain network response without adding another customer.
      const { data: existing } = await supabase
        .from("customers")
        .select("*")
        .eq("id", row.id)
        .maybeSingle();
      if (
        !existing ||
        existing.name !== row.name ||
        existing.shop_no !== row.shop_no ||
        existing.phone !== row.phone
      )
        throw saveError;
    }
    const status = await checkpointAfterSave({
      ...row,
      userId: user.id,
      newCustomer: true,
      customerId: row.id,
    });
    if (status === "pending")
      Alert.alert(
        "Customer saved",
        "Open Integrity Check to review the checkpoint. Do not add the customer again.",
      );
    setSearch("");
    await reload();
  }
  return {
    customers,
    filteredCustomers,
    search,
    setSearch,
    totalBalance: customers.reduce((s, c) => s + Math.max(0, c.balance), 0),
    addCustomer,
    loading,
    error,
    reload,
  };
}
