# Parchi Book 1.3.0

A mobile ledger for shopkeepers built with React Native, Expo SDK 58, Expo Router, plain JavaScript and Supabase. Android application ID `com.parchibook.ledger`, version code 2.

## Install the test APK

On a 64-bit ARM phone running Android 7 or later, open the supplied APK and choose Install or Update. Keep the previous signed test build installed when updating. If Android reports a signature conflict, stop before uninstalling. Clearing storage or uninstalling can erase the device checkpoint. Preserve your original receipts independently.

The APK includes the public Supabase client settings. Sign in using the existing shop account. Internet access is needed for cloud records. Native screenshot protection is enabled. The images in screenshots/ come from a browser run with fictional accounts and balances.

## Run the source project

1. Extract the ZIP and open the folder with package.json. This is a complete Expo client. Keep your existing backend and a backup of your local .env.
2. With Node 24 and npm installed, run `npm ci`.
3. Copy .env.example to .env. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your project’s public client values. Never put a service role key or database password in the mobile app.
4. Run `npx expo start --clear` for development. To generate a local Android development build with the Android SDK installed, run `npx expo run:android`. A development build uses its own signing certificate. Use a separate device or emulator to keep your installed test APK intact.
5. Run `npm test` and `npm run lint` to verify the JavaScript project.

No database migration is required for the visual update. This client connects to an existing Parchi Book backend. It expects Supabase Auth, customers and entries with account isolation, the private parchis storage bucket and the functions append_verified_entry, edit_verified_entry and cancel_verified_entry. Edits and cancellations require compatible V4 event records. No database provisioning, private signing keys, or live customer exports are included.

## Walkthrough

- Sign in or create an account and confirm the email. Use Add Customer to enter a name, shop number and Pakistani mobile number.
- Tap New Parchi and choose the customer. Goods records a sale. A sale of Rs. 2,600 with Rs. 1,200 paid now increases the balance by Rs. 1,400. Payment records money received against a balance.
- To Collect sums positive customer balances. To Pay sums customer advances. Total Balance subtracts advances from collections. Each card shows the current customer balance. Tap a name for the ledger or a parchi number for a specific record. Receipt numbers restart for each customer.
- Use Edit Entry to revise the amount or description and give a reason. Review the new balance before saving. Cancel Entry reverses the effective amount. View History shows how the entry changed.
- Remind opens a WhatsApp draft. Review the recipient and amount before sending. Download PDF exports the full balance report through the system share or print dialog.
- Integrity Check compares the ledger with a checkpoint on this device. Review receipts before trusting an initial baseline. Older records have more limited coverage. An administrator who can rewrite the database may also rebuild its hashes. Keep separate receipts, particularly before changing devices.

## Project map

- src/app contains the authentication, dashboard, ledger, entry and verification routes.
- src/components/book contains shared emerald surfaces, dashboard actions and PDF reporting.
- src/constants holds design tokens. src/hooks, src/context and src/lib handle data, sessions, balances, receipts, validation and integrity checks.
- tests contains ledger, history, paid-at-sale and integrity unit tests.

## Verification scope

51 unit tests passed. Browser tests exercised the screen flows at 320 and 390 pixels with simulated Supabase responses, including review dialogs for edits and cancellations. A browser PDF report and navigation were also checked. Before presenting, use a separate test account to verify live sign-in, saves, native photo capture, WhatsApp handoff, PDF sharing and checkpoint persistence on your phone.
