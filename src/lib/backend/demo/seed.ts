// The sample data of demo mode: the fake users, mailboxes and mails you see on first
// start. Edit this file to change what the demo shows. Tests may rely on its content.

import type { Message } from "../types.ts";
import {
  DEFAULT_SETTINGS,
  STATE_VERSION,
  hashPassword,
  type DemoState,
} from "./store.ts";
import {
  seedContacts,
  seedLabels,
  seedMailboxes,
  seedSignatures,
  seedTemplates,
} from "./seed-directory.ts";
import { seedEnquiryMessages } from "./seed-messages-enquiries.ts";
import { seedRecentMessages } from "./seed-messages-recent.ts";
import { seedEarlierMessages } from "./seed-messages-earlier.ts";
import { seedOlderAndSentMessages } from "./seed-messages-older-sent.ts";
import { seedFolderMessages } from "./seed-messages-folders.ts";

// Dates are counted back from "now", so the demo mail always looks recent.
export async function createSeedState(
  nowMs: number = Date.now(),
): Promise<DemoState> {
  const demoUserId = "user-demo-admin";
  const { salt: passwordSalt, hash: passwordHash } =
    await hashPassword("demo1234");

  const mailboxes = seedMailboxes();
  const labels = seedLabels();
  const signatures = seedSignatures();
  const templates = seedTemplates();
  const messages: Message[] = [
    ...seedEnquiryMessages(nowMs),
    ...seedRecentMessages(nowMs),
    ...seedEarlierMessages(nowMs),
    ...seedOlderAndSentMessages(nowMs),
    ...seedFolderMessages(nowMs),
  ];
  const contacts = seedContacts(nowMs);

  return {
    version: STATE_VERSION,
    users: [
      {
        id: demoUserId,
        email: "demo@frankiflow.de",
        name: "Demo Admin",
        role: "admin",
        mailboxAddresses: ["info@frankiflow.de", "team@frankiflow.de"],
        passwordSalt,
        passwordHash,
      },
    ],
    mailboxes,
    messages,
    labels,
    contacts,
    settingsByUser: {
      [demoUserId]: { ...DEFAULT_SETTINGS },
    },
    signaturesByUser: {
      [demoUserId]: signatures.map((s) => ({ ...s })),
    },
    templatesByUser: {
      [demoUserId]: templates.map((t) => ({ ...t })),
    },
    customAttachments: {},
  };
}
