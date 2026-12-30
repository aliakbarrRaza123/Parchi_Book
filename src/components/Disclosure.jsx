import { useState } from "react";
import { View } from "react-native";
import AppButton from "./AppButton";
export default function Disclosure({ title = "Verification details", children }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <AppButton
        title={`${open ? "Hide" : "Show"} ${title.toLowerCase()}`}
        variant="outline"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      />
      {open && children}
    </View>
  );
}
