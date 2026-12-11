// Fixed rules shared by the demo backend files.
import type { Message } from "../types.ts";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Scheduled sends must be at least this far ahead (same as the live backend). */
export const MIN_SCHEDULE_LEAD_MS = 60_000;

export const ALLOWED_MOVE_FOLDERS = new Set<Message["folder"]>([
  "inbox",
  "archive",
  "spam",
  "trash",
  "snoozed",
]);
