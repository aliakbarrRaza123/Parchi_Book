import { useState } from "react";
import { Pressable, Text, Linking, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Sheet } from "../Controls";
import { money, whatsappUrl } from "../../lib/ledger";
import { customerLabel } from "../../lib/display";
import { balancePDF } from "./BalancePDF";
import { Section } from "./Surface";
import { s, green } from "./styles";

function Option({ label, onPress, selected, amount }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.option}>
      <Text style={[s.link, s.flex]}>{label}</Text>
      {amount != null && <Text style={s.amount}>{money(amount)}</Text>}
      {onPress && (
        <Ionicons
          name={selected ? "checkmark-outline" : "chevron-forward-outline"}
          size={18}
          color={green}
        />
      )}
    </Pressable>
  );
}

export default function Actions({
  panel,
  open,
  customers,
  collect,
  pay,
  target,
  request,
  add,
  ledger,
  filter,
  choose,
  disabled,
}) {
  const [busy, setBusy] = useState(false);
  const close = () => open("");
  const due = customers.filter((c) => c.balance > 0);
  const advances = customers.filter((c) => c.balance < 0);
  const draft = target
    ? "Assalam o Alaikum " +
      target.name +
      ", your outstanding balance is " +
      money(target.balance) +
      ". Please arrange payment when convenient. Thank you."
    : "";
  async function send() {
    try {
      await Linking.openURL(whatsappUrl(target.phone, draft));
      close();
    } catch {
      Alert.alert(
        "Could not open WhatsApp",
        "Check the customer phone number and your connection.",
      );
    }
  }
  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      await balancePDF(customers, collect, pay);
      close();
    } catch {
      Alert.alert(
        "Could not export PDF",
        "Check that printing or sharing is available and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title={panel} visible busy={busy} onClose={close}>
      {panel === "Filter balances" ? (
        ["All", "Due", "Paid", "Advance"].map((f) => (
          <Option
            key={f}
            label={f}
            selected={filter === f}
            onPress={() => {
              choose(f);
              close();
            }}
          />
        ))
      ) : disabled ? (
        <Text style={s.meta}>Balances unavailable. Reload the ledger to continue.</Text>
      ) : panel === "Download PDF" ? (
        <>
          <Section icon="document-text-outline" title="Customer balance report" />
          <Text style={s.meta}>
            Includes names, shop numbers and current balances for all customers. Choose
            where to save or share your PDF.
          </Text>
          <Option label={busy ? "Preparing PDF…" : "Create PDF"} onPress={download} />
        </>
      ) : panel === "View Reports" ? (
        <>
          <Option
            label={"To Collect · " + due.length}
            amount={collect}
            onPress={() => {
              choose("Due");
              close();
            }}
          />
          <Option
            label={"To Pay · " + advances.length}
            amount={pay}
            onPress={() => {
              choose("Advance");
              close();
            }}
          />
          <Option
            label={"Settled · " + (customers.length - due.length - advances.length)}
            onPress={() => {
              choose("Paid");
              close();
            }}
          />
          <Text style={s.meta}>
            To Pay is customer credit held as advance. Total Balance is To Collect minus To
            Pay.
          </Text>
          <Option label="Download PDF" onPress={() => open("Download PDF")} />
        </>
      ) : panel === "Reminder" && target ? (
        <>
          <Text style={s.name}>{target.name}</Text>
          <Text style={s.meta}>{customerLabel(target)}</Text>
          <Text style={s.amount}>{money(target.balance)}</Text>
          <Text
            style={[
              s.link,
              { padding: 14, backgroundColor: "#E8F5ED", borderRadius: 10, lineHeight: 21 },
            ]}
          >
            {draft}
          </Text>
          <Option label="Open WhatsApp draft" onPress={send} />
        </>
      ) : panel === "Customer actions" && target ? (
        <>
          <Text style={s.name}>{target.name}</Text>
          <Text style={s.meta}>{customerLabel(target)}</Text>
          <Option label="Open ledger" onPress={() => ledger(target)} />
          <Option label="Add entry" onPress={() => add(target)} />
        </>
      ) : panel === "Add Parchi" ? (
        <>
          <Option label="Add Customer" onPress={() => open("Add Customer")} />
          {customers.map((c) => (
            <Option
              key={c.id}
              label={c.name + " · Shop " + c.shopNo}
              onPress={() => add(c)}
            />
          ))}
        </>
      ) : (
        <>
          <Text style={s.meta}>
            {!due.length
              ? "No outstanding balances."
              : panel === "Notifications"
                ? "Customers with outstanding balances"
                : "Choose a customer to review the payment request."}
          </Text>
          {due.map((c) => (
            <Option
              key={c.id}
              label={c.name + " · Shop " + c.shopNo}
              amount={c.balance}
              onPress={() => (panel === "Notifications" ? ledger(c) : request(c))}
            />
          ))}
        </>
      )}
    </Sheet>
  );
}
