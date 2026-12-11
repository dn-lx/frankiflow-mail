// Small state types shared by the composer form and its hooks.

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/* ------------------------------------------------------------------ */
/* Form                                                                */
/* ------------------------------------------------------------------ */

export type ConfirmState =
  | null
  | { kind: "discard" }
  | { kind: "closeUnsaved" }
  | { kind: "warn"; warnings: string[]; scheduledAt?: string };
