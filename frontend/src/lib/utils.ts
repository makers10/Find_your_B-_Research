import { cn } from "cn";

export { cn };

export function safeExternalUrl(raw?: string | null): string {
  if (!raw) return "#";
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return "#";
}
