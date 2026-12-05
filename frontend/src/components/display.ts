/** Small display helpers on top of lib/format (UI wording only, no money math). */

/** 600 -> "10 min", 3600 -> "1 h", 5400 -> "90 min". */
export function formatWindow(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600} h`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds} s`;
}

/** Compact label for tight spots: "10m", "1h". */
export function formatWindowShort(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
}

/** "3s ago", "4m ago", "2h ago". */
export function formatAgo(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

/** Local date and time, e.g. "2 Dec, 14:05". */
export function formatDateTime(unix: number): string {
  return new Date(unix * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Replace the ASCII hyphen Intl uses for negatives with a true minus sign. */
export function minus(text: string): string {
  return text.replace(/^-/, "−");
}
