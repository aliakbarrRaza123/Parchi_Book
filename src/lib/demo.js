import { randomUUID } from "expo-crypto";
import { supabase } from "../config/supabase";
import { getCustomerRows, appendEntry } from "./api";
import { today } from "./ledger";

export async function loadDemo() {
  if (!__DEV__) return;
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId || (await getCustomerRows()).length)
    throw new Error("Use an empty test account.");
  const samples = [
    ["Haji Bashir Traders", "14", "03004128901", 48500],
    ["Al-Madina Fabrics", "28", "03218491022", 112000],
    ["Bismillah Garments", "07", "03334519820", 64300],
    ["Lahore Hosiery Mart", "41", "03019923410", 89000],
    ["Siddiqui General Store", "19", "03454011782", 29000],
  ];
  for (const [name, shop, phone, balance] of samples) {
    const customerId = randomUUID();
    const { error } = await supabase
      .from("customers")
      .insert({ id: customerId, name, shop_no: shop, phone, user_id: userId });
    if (error) throw error;
    for (const [type, amount] of [
      ["goods", balance + 5000],
      ["payment", 5000],
    ]) {
      await appendEntry({
        id: randomUUID(),
        customerId,
        type,
        amount,
        date: today(),
        due: null,
        note: "Demo record",
        path: null,
        correctsId: null,
      });
    }
  }
}
