// Small builders for the demo seed data: relative dates, sender addresses and the
// makeMessage function used by the seed-messages-*.ts files.

import type { AttachmentMeta, Message, Priority } from "../types.ts";

export const INFO_SENDER = {
  address: "info@frankiflow.de",
  name: "FrankiFlow",
};
export const TEAM_SENDER = {
  address: "team@frankiflow.de",
  name: "FrankiFlow Team",
};

export function isoOffset(
  baseMs: number,
  days: number,
  hours = 0,
  minutes = 0,
): string {
  const ms = baseMs + days * 86_400_000 + hours * 3_600_000 + minutes * 60_000;
  return new Date(ms).toISOString();
}

export function tomorrowAtEightIso(baseMs: number): string {
  const d = new Date(baseMs + 86_400_000);
  d.setHours(8, 0, 0, 0);
  return d.toISOString();
}

function makePreview(text: string): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 130 ? `${compact.slice(0, 127)}...` : compact;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function textToHtml(text: string): string {
  return text
    .split("\n\n")
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

interface SeedMsgInput {
  id: string;
  threadId: string;
  mailboxId: string;
  direction: Message["direction"];
  folder: Message["folder"];
  from: { address: string; name: string };
  to: string[];
  cc?: string[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  isRead: boolean;
  isStarred?: boolean;
  isPinned?: boolean;
  priority?: Priority;
  attachments?: Omit<AttachmentMeta, "messageId">[];
  labelIds?: string[];
  timestamp: string;
  snoozedUntil?: string;
  scheduledAt?: string;
  inReplyTo?: string;
}

export function makeMessage(input: SeedMsgInput): Message {
  const attachments: AttachmentMeta[] = (input.attachments ?? []).map(
    (att) => ({
      ...att,
      messageId: input.id,
    }),
  );
  return {
    id: input.id,
    threadId: input.threadId,
    mailboxId: input.mailboxId,
    direction: input.direction,
    folder: input.folder,
    from: input.from,
    to: input.to,
    cc: input.cc ?? [],
    bcc: [],
    subject: input.subject,
    textBody: input.textBody,
    htmlBody: input.htmlBody ?? textToHtml(input.textBody),
    preview: makePreview(input.textBody),
    isRead: input.isRead,
    isStarred: input.isStarred ?? false,
    isPinned: input.isPinned ?? false,
    priority: input.priority ?? "normal",
    hasAttachments: attachments.length > 0,
    attachments,
    labelIds: input.labelIds ?? [],
    sentAt:
      input.direction === "outbound" && input.folder === "sent"
        ? input.timestamp
        : undefined,
    receivedAt: input.direction === "inbound" ? input.timestamp : undefined,
    snoozedUntil: input.snoozedUntil,
    scheduledAt: input.scheduledAt,
    inReplyTo: input.inReplyTo,
    createdAt: input.timestamp,
    updatedAt: input.timestamp,
  };
}
