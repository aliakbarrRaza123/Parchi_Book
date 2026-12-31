import { Input as TextInput } from "../ui";
import { failure } from "../../lib/errors";
import { validateCustomer } from "../../lib/validation";
import * as Crypto from "expo-crypto";
import { useRef, useState } from "react";
import { Text } from "react-native";
import { Sheet } from "../Controls";
import AppButton from "../AppButton";
import { useTheme } from "../../constants/styles";

export default function AddCustomerModal({ onClose, onAdd }) {
  const { colors, styles } = useTheme();

  const [name, setName] = useState("");
  const [shopNo, setShopNo] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const [hasRequest, setHasRequest] = useState(false);
  const lock = useRef(false);
  async function saveCustomer() {
    if (lock.current) return;
    const problem = validateCustomer(name, shopNo, phone);
    if (problem) {
      setError(problem);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (!request.current) {
        request.current = { id: Crypto.randomUUID(), name, shopNo, phone };
        setHasRequest(true);
      }
      const p = request.current;
      await onAdd(p.name, p.shopNo, p.phone, p.id);
      onClose();
    } catch (e) {
      setError(
        failure(e) +
          " Retry keeps the same request. Before starting another request, check the customer list.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet visible title="Add Customer" busy={busy} onClose={onClose} closeLabel="Cancel">
      <TextInput
        label="Name"
        icon="person-outline"
        editable={!busy && !hasRequest}
        accessibilityLabel="Customer name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Tariq Cloth House"
        placeholderTextColor={colors.muted}
        maxLength={60}
      />
      <TextInput
        label="Shop number"
        icon="storefront-outline"
        editable={!busy && !hasRequest}
        accessibilityLabel="Shop number"
        value={shopNo}
        onChangeText={setShopNo}
        placeholder="e.g. Shop #32"
        placeholderTextColor={colors.muted}
        maxLength={20}
      />
      <TextInput
        label="Phone number"
        icon="call-outline"
        editable={!busy && !hasRequest}
        accessibilityLabel="Phone number"
        value={phone}
        onChangeText={setPhone}
        placeholder="03XX-XXXXXXX"
        placeholderTextColor={colors.muted}
        keyboardType="phone-pad"
        maxLength={24}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <AppButton
        fullWidth
        title={hasRequest ? "Retry Save" : "Save Customer"}
        loading={busy}
        onPress={saveCustomer}
      />
    </Sheet>
  );
}
