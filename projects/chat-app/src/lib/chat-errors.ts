/** Turns whatever useChat gives us into one short, honest sentence for the user. */
export function describeChatError(error: Error | undefined): string {
  const raw = error?.message ?? "";
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return "Can't reach the server. Check your connection, then try again.";
  }
  let message = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: unknown };
    if (typeof parsed.error === "string") message = parsed.error;
  } catch {
    // not JSON: use the text as is
  }
  if (/rate limit|429/i.test(message)) return "Too many requests right now. Wait a minute, then try again.";
  if (message && message.length < 140) return message;
  return "Something went wrong getting a reply.";
}