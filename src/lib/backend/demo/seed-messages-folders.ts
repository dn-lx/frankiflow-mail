// Demo mail, messages 35-45 (drafts, scheduled, snoozed, archive, spam, trash).
// Used by createSeedState in seed.ts; the order of the files is the order of the list.

import type { Message } from "../types.ts";
import {
  INFO_SENDER,
  TEAM_SENDER,
  isoOffset,
  makeMessage,
  tomorrowAtEightIso,
} from "./seed-helpers.ts";

export function seedFolderMessages(nowMs: number): Message[] {
  const infoSender = { ...INFO_SENDER };
  const teamSender = { ...TEAM_SENDER };

  return [
    // 35. Draft 1
    makeMessage({
      id: "msg-35",
      threadId: "th-35",
      mailboxId: "mb-info",
      direction: "draft",
      folder: "drafts",
      from: infoSender,
      to: ["verwaltung@roedelheim-park.example.de"],
      subject: "Angebot Treppenhausreinigung Rödelheim",
      textBody:
        "Guten Tag,\n\nvielen Dank für den angenehmen Vor-Ort-Termin in Rödelheim. Gerne unterbreiten wir Ihnen folgendes Angebot für die wöchentliche Treppenhausreinigung:",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, 0, -1, 0),
    }),

    // 36. Draft 2
    makeMessage({
      id: "msg-36",
      threadId: "th-36",
      mailboxId: "mb-team",
      direction: "draft",
      folder: "drafts",
      from: teamSender,
      to: ["sofia.lange@example.de"],
      subject: "Wochenplan Team Nordend",
      textBody:
        "Hallo Sofia,\n\nfür die kommende Woche haben wir zwei neue Airbnb-Objekte im Nordend aufgenommen. Details trage ich noch nach.",
      isRead: true,
      timestamp: isoOffset(nowMs, -1, -7, 0),
    }),

    // 37. Scheduled (send in 2 days)
    makeMessage({
      id: "msg-37",
      threadId: "th-37",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "scheduled",
      from: infoSender,
      to: ["nina.keller@example.de"],
      subject: "Terminerinnerung: Ihre Grundreinigung am Montag",
      textBody:
        "Guten Tag Frau Keller,\n\nkleine Erinnerung an Ihren Reinigungstermin am Montag um 08:30 Uhr. Wir freuen uns auf Sie!\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-termine"],
      scheduledAt: isoOffset(nowMs, 2, 0, 0),
      timestamp: isoOffset(nowMs, 0, -2, 0),
    }),

    // 38. Snoozed (until tomorrow 08:00)
    makeMessage({
      id: "msg-38",
      threadId: "th-38",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "snoozed",
      from: {
        address: "info@praxis-berger.example.de",
        name: "Praxisgemeinschaft Berger Straße",
      },
      to: ["info@frankiflow.de"],
      subject: "Rückmeldung zum Angebot Praxisreinigung",
      textBody:
        "Guten Tag, wir besprechen Ihr Angebot morgen früh in der Teambesprechung und melden uns anschließend wegen der Vertragsdetails.",
      isRead: false,
      labelIds: ["lbl-angebote"],
      snoozedUntil: tomorrowAtEightIso(nowMs),
      timestamp: isoOffset(nowMs, -1, -3, 0),
    }),

    // 39. Archive 1
    makeMessage({
      id: "msg-39",
      threadId: "th-39",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "archive",
      from: {
        address: "t.becker@bockenheim-atelier.example.de",
        name: "Tobias Becker",
      },
      to: ["info@frankiflow.de"],
      subject: "Vielen Dank für die Fensterreinigung!",
      textBody:
        "Hallo liebes Team, die Fenster sehen fantastisch aus. Bis zum nächsten Quartal!",
      isRead: true,
      isStarred: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -15, -2, 0),
    }),

    // 40. Archive 2
    makeMessage({
      id: "msg-40",
      threadId: "th-40",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "archive",
      from: {
        address: "buchhaltung@nordstern-beratung.example.de",
        name: "Nordstern Buchhaltung",
      },
      to: ["info@frankiflow.de"],
      subject: "Zahlungsavis Rechnung Nr. 2026-1055",
      textBody:
        "Guten Tag, der Betrag aus Rechnung Nr. 2026-1055 wurde heute per Überweisung angewiesen.",
      isRead: true,
      labelIds: ["lbl-rechnungen"],
      timestamp: isoOffset(nowMs, -20, -4, 0),
    }),

    // 41. Archive 3
    makeMessage({
      id: "msg-41",
      threadId: "th-41",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "archive",
      from: { address: "jan.meyer@example.de", name: "Jan Meyer" },
      to: ["team@frankiflow.de"],
      subject: "Urlaubswunsch Oktober genehmigt",
      textBody: "Danke für die schnelle Genehmigung meines Urlaubsantrags!",
      isRead: true,
      timestamp: isoOffset(nowMs, -28, -1, 0),
    }),

    // 42. Archive 4 (English)
    makeMessage({
      id: "msg-42",
      threadId: "th-42",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "archive",
      from: { address: "claire.bennett@example.org", name: "Claire Bennett" },
      to: ["info@frankiflow.de"],
      subject: "Completed: Airbnb deep clean Westend",
      textBody:
        "Everything looked spotless after the deep clean. Five stars from our guests again!",
      isRead: true,
      timestamp: isoOffset(nowMs, -35, -3, 0),
    }),

    // 43. Spam (phishing-like)
    makeMessage({
      id: "msg-43",
      threadId: "th-43",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "spam",
      from: {
        address: "security-alert@verify-konto-now.example.com",
        name: "Konto-Sicherheitsteam",
      },
      to: ["info@frankiflow.de"],
      subject: "DRINGEND: Ihr Geschäftskonto wird in 24 Stunden gesperrt!",
      textBody:
        "Sehr geehrter Kunde, wir haben ungewöhnliche Aktivitäten festgestellt. Bitte bestätigen Sie sofort Ihre Zugangsdaten unter https://verify-konto-now.example.com/login um eine Sperrung zu verhindern.",
      isRead: false,
      timestamp: isoOffset(nowMs, -1, -11, 0),
    }),

    // 44. Trash 1
    makeMessage({
      id: "msg-44",
      threadId: "th-44",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "trash",
      from: {
        address: "promo@buero-discount.example.com",
        name: "Büro-Discount",
      },
      to: ["info@frankiflow.de"],
      subject: "Nur heute: Druckerpapier im Sonderangebot",
      textBody: "Sparen Sie bis zu 40% auf Kopierpapier und Aktenordner.",
      isRead: true,
      timestamp: isoOffset(nowMs, -16, -6, 0),
    }),

    // 45. Trash 2
    makeMessage({
      id: "msg-45",
      threadId: "th-45",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "trash",
      from: { address: "sofia.lange@example.de", name: "Sofia Lange" },
      to: ["team@frankiflow.de"],
      subject: "Testnachricht Einsatzplan (bitte löschen)",
      textBody:
        "Das war nur ein Test für die neue Dienstplan-Liste, kann in den Papierkorb.",
      isRead: true,
      timestamp: isoOffset(nowMs, -24, -2, 0),
    }),
  ];
}
