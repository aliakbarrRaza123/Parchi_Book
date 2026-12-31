import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { money, today } from "../../lib/ledger";

const escapeText = (value) =>
  String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function balancePDF(customers, collect, pay) {
  const rows = customers
    .map(
      (c) =>
        "<tr><td>" +
        escapeText(c.name) +
        "</td><td>" +
        escapeText(c.shopNo) +
        "</td><td>" +
        money(Math.max(0, c.balance)) +
        "</td><td>" +
        money(Math.max(0, -c.balance)) +
        "</td></tr>",
    )
    .join("");
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px sans-serif;color:#111827;padding:24px;font-variant-numeric:tabular-nums}h1{color:#0F5132}table{width:100%;border-collapse:collapse}td,th{padding:10px;text-align:left;border-bottom:1px solid #E6E4DF}th{background:#F8F7F4}tr{break-inside:avoid}</style></head><body><h1>Parchi Book</h1>Customer balances · ' +
    today() +
    "<h2>Total Balance · " +
    money(collect - pay) +
    "</h2><table><thead><tr><th>Customer</th><th>Shop</th><th>To Collect</th><th>To Pay</th></tr></thead><tbody>" +
    rows +
    "<tr><th>Totals</th><th></th><th>" +
    money(collect) +
    "</th><th>" +
    money(pay) +
    "</th></tr></tbody></table></body></html>";
  if (Platform.OS === "web") {
    const win = window.open("", "_blank");
    if (!win) throw new Error("Popup blocked");
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
    return;
  }
  if (!(await Sharing.isAvailableAsync())) return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle: "Save or share balance report",
  });
}
