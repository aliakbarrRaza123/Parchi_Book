import { Ionicons } from "@expo/vector-icons";
const aliases = {
  "receipt-long": "receipt-outline",
  "arrow-back": "arrow-back-outline",
  "verified-user": "shield-checkmark-outline",
  "gpp-bad": "shield-outline",
  "visibility-off": "eye-off-outline",
  visibility: "eye-outline",
  send: "paper-plane-outline",
  edit: "create-outline",
  history: "time-outline",
  cancel: "close-circle-outline",
  lock: "lock-closed-outline",
  info: "information-circle-outline",
  "photo-camera": "camera-outline",
  mail: "mail-outline",
  inbox: "file-tray-outline",
  close: "close-outline",
  add: "add-outline",
};
export default function LineIcon({ name, ...props }) {
  return <Ionicons {...props} name={aliases[name] || name} />;
}
