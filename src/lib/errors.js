// Never display arbitrary server messages: SQL errors can include private row values.
export function failure(error) {
  const messages = {
    invalid_credentials: "Email or password is incorrect.",
    email_not_confirmed: "Confirm your email, then sign in.",
    user_already_exists: "Check your email for next steps, or return to sign in.",
    weak_password:
      "Choose a stronger password with at least 8 characters, a letter and a digit.",
    over_email_send_rate_limit: "Please wait before requesting another email.",
    over_request_rate_limit: "Too many attempts. Please wait and try again.",
    42501: "You do not have access to this record. Try signing in again.",
    PGRST202:
      "Save function unavailable. Check that the latest Supabase migration was installed and retry.",
    PGRST116: "This record is unavailable in your account.",
    PB001: "Nothing changed. Update the amount or description before saving.",
    PB002: "This entry is already cancelled. Check its history before trying again.",
    PB003: "Cancelled entries cannot be changed.",
    PB004: "This entry is unavailable in your account.",
    PB005: "Check the entered details and try again.",
    PB006: "Open the original entry to edit or cancel it.",
    23514: "Some details are invalid. Check the values before saving.",
    23505: "This request may already be saved. Check your ledger before starting again.",
  };
  return (
    (Object.hasOwn(messages, error?.code) ? messages[error.code] : null) ||
    "Could not complete this request. Check your connection and try again."
  );
}
