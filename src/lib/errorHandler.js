export function handleError(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  if (typeof error?.message === "string") {
    const safeMessage = error.message.trim();
    if (safeMessage && safeMessage.length <= 180) return safeMessage;
  }
  return fallback;
}
