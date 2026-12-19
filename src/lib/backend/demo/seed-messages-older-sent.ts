// Demo mail, messages 29-34 (last month and sent mail).
// Used by createSeedState in seed.ts; the order of the files is the order of the list.

import type { Message } from "../types.ts";
import {
  INFO_SENDER,
  TEAM_SENDER,
  isoOffset,
  makeMessage,
} from "./seed-helpers.ts";

export function seedOlderAndSentMessages(nowMs: number): Message[] {
  const infoSender = { ...INFO_SENDER };
  const teamSender = { ...TEAM_SENDER };

  return [
    // 29. Sonderreinigung nach Renovierung (last month)
    makeMessage({
      id: "msg-29",
      threadId: "th-29",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "architektur@stadtbau-ffm.example.de",
        name: "Büro Stadtbau",
      },
      to: ["info@frankiflow.de"],
      subject: "Baufeinreinigung nach Altbausanierung",
      textBody:
        "Sehr geehrte Damen und Herren, wir benötigen Ende nächsten Monats eine Baufeinreinigung für zwei sanierte Etagen im Bahnhofsviertel.",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -32, -2, 0),
    }),

    // 30. Quartalsabrechnung (last month)
    makeMessage({
      id: "msg-30",
      threadId: "th-30",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "hausverwaltung@mainblick-hv.example.de",
        name: "Sabine Krüger",
      },
      to: ["info@frankiflow.de"],
      subject: "Quartalsabrechnung Objekte Bornheim & Nordend",
      textBody:
        "Guten Tag, bitte denken Sie bei der nächsten Sammelrechnung an die Aufschlüsselung nach den drei Hausnummern.",
      isRead: true,
      labelIds: ["lbl-rechnungen"],
      timestamp: isoOffset(nowMs, -38, -5, 0),
    }),

    // 31. Sent: Angebot PDF
    makeMessage({
      id: "msg-31",
      threadId: "th-31",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["k.vogt@praxis-berger.example.de"],
      subject: "Angebot Büroreinigung Berger Straße",
      textBody:
        "Guten Tag Frau Vogt,\n\nim Anhang erhalten Sie wie besprochen unser Angebot für die wöchentliche Reinigung Ihrer Räumlichkeiten in der Berger Straße.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-angebote"],
      attachments: [
        {
          id: "att-31-1",
          filename: "Angebot-Berger-Strasse.pdf",
          contentType: "application/pdf",
          size: 5400,
        },
      ],
      timestamp: isoOffset(nowMs, 0, -4, -30),
    }),

    // 32. Sent: Terminbestätigung
    makeMessage({
      id: "msg-32",
      threadId: "th-32",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["a.lehmann@example.de"],
      subject: "Terminbestätigung Wohnungsreinigung Dornbusch",
      textBody:
        "Guten Tag Herr Lehmann,\n\nwir bestätigen Ihren Termin am Freitag um 09:00 Uhr in Dornbusch. Unser Team klingelt pünktlich bei Ihnen.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, -1, -1, 0),
    }),

    // 33. Sent: Team Einsatzplan
    makeMessage({
      id: "msg-33",
      threadId: "th-33",
      mailboxId: "mb-team",
      direction: "outbound",
      folder: "sent",
      from: teamSender,
      to: ["jan.meyer@example.de", "sofia.lange@example.de"],
      subject: "Einsatzplan Freitag – Touren Westend & Sachsenhausen",
      textBody:
        "Hallo zusammen, anbei die Übersicht für Freitag: Tour A (Westend) startet um 07:30 Uhr, Tour B (Sachsenhausen) um 08:30 Uhr.",
      isRead: true,
      timestamp: isoOffset(nowMs, -3, -3, 0),
    }),

    // 34. Sent: Zahlungserinnerung
    makeMessage({
      id: "msg-34",
      threadId: "th-34",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["buchhaltung@alpha-media.example.de"],
      subject: "Freundliche Zahlungserinnerung: Rechnung Nr. 2026-1098",
      textBody:
        "Sehr geehrte Damen und Herren,\n\nwir erlauben uns eine kurze Erinnerung an unsere Rechnung Nr. 2026-1098 vom Vormonat über 340,00 €.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-rechnungen"],
      timestamp: isoOffset(nowMs, -5, -4, 0),
    }),
  ];
}
