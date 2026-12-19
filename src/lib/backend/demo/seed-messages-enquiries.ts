// Demo mail, messages 1-5 (new enquiries and the long 8-message thread).
// Used by createSeedState in seed.ts; the order of the files is the order of the list.

import type { Message } from "../types.ts";
import { INFO_SENDER, isoOffset, makeMessage } from "./seed-helpers.ts";

export function seedEnquiryMessages(nowMs: number): Message[] {
  const infoSender = { ...INFO_SENDER };

  return [
    // 1. Pinned + High Priority + Starred + Unread (Today)
    makeMessage({
      id: "msg-01",
      threadId: "th-01",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "katrin.weber@example.de", name: "Katrin Weber" },
      to: ["info@frankiflow.de"],
      subject: "Dringende Anfrage: Wohnungsreinigung in Sachsenhausen",
      textBody:
        "Guten Tag liebes FrankiFlow-Team,\n\nwir ziehen am kommenden Freitag in unsere 95 m² Wohnung in Frankfurt-Sachsenhausen ein und benötigen dringend eine gründliche Wohnungsreinigung inklusive Küche und zwei Bädern.\n\nHaben Sie am Mittwoch oder Donnerstag noch ein Zeitfenster frei? Über eine kurze Rückmeldung freue ich mich sehr.\n\nFreundliche Grüße\nKatrin Weber",
      isRead: false,
      isStarred: true,
      isPinned: true,
      priority: "high",
      labelIds: ["lbl-angebote", "lbl-termine"],
      timestamp: isoOffset(nowMs, 0, -1, -20),
    }),

    // 2. Büroreinigung + PDF attachment (Today)
    makeMessage({
      id: "msg-02",
      threadId: "th-02",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "m.hoffmann@nordstern-beratung.example.de",
        name: "Markus Hoffmann",
      },
      to: ["info@frankiflow.de"],
      subject: "Anfrage Büroreinigung Westend (320 m², 2x wöchentlich)",
      textBody:
        "Hallo zusammen,\n\nunser Beratungsbüro im Westend sucht einen zuverlässigen Partner für die Unterhaltsreinigung (ca. 320 m², zwei Mal pro Woche ab 18:00 Uhr). Im Anhang finden Sie unseren Grundriss als PDF.\n\nBitte senden Sie uns ein Angebot mit monatlicher Pauschale.\n\nBeste Grüße\nMarkus Hoffmann",
      isRead: false,
      labelIds: ["lbl-angebote"],
      attachments: [
        {
          id: "att-02-1",
          filename: "Grundriss-Buero-Westend.pdf",
          contentType: "application/pdf",
          size: 4820,
        },
      ],
      timestamp: isoOffset(nowMs, 0, -2, -45),
    }),

    // 3. Treppenhausreinigung 2-message thread (Today)
    makeMessage({
      id: "msg-03a",
      threadId: "th-03",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "hausverwaltung@mainblick-hv.example.de",
        name: "Sabine Krüger",
      },
      to: ["info@frankiflow.de"],
      subject: "Treppenhausreinigung Bornheim – Starttermin nächste Woche",
      textBody:
        "Guten Morgen,\n\nwir möchten die wöchentliche Treppenhausreinigung für unser Objekt in der Berger Straße (4 Etagen) ab nächstem Dienstag beauftragen. Passt 08:30 Uhr für den ersten Einsatz?\n\nViele Grüße\nSabine Krüger",
      isRead: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, 0, -5, 0),
    }),
    makeMessage({
      id: "msg-03b",
      threadId: "th-03",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["hausverwaltung@mainblick-hv.example.de"],
      subject: "Re: Treppenhausreinigung Bornheim – Starttermin nächste Woche",
      textBody:
        "Guten Tag Frau Krüger,\n\ndas passt hervorragend. Unser Team ist nächsten Dienstag um 08:30 Uhr vor Ort. Den Zugangscode haben wir bereits notiert.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-termine"],
      inReplyTo: "msg-03a",
      timestamp: isoOffset(nowMs, 0, -3, -15),
    }),

    // 4. Staircase SVG photo attachments (Today)
    makeMessage({
      id: "msg-04",
      threadId: "th-04",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "p.richter@ostend-wohnen.example.de",
        name: "Peter Richter",
      },
      to: ["info@frankiflow.de"],
      subject: "Fotos vom Treppenhaus Ostend für die Erstreinigung",
      textBody:
        "Hallo FrankiFlow-Team,\n\nwie telefonisch besprochen sende ich Ihnen zwei Aufnahmen vom Treppenhaus (Erdgeschoss und 2. OG), damit Sie den Aufwand für die Grundreinigung einschätzen können.\n\nViele Grüße\nPeter Richter",
      isRead: false,
      labelIds: ["lbl-angebote"],
      attachments: [
        {
          id: "att-04-1",
          filename: "treppenhaus-erdgeschoss.svg",
          contentType: "image/svg+xml",
          size: 1420,
        },
        {
          id: "att-04-2",
          filename: "treppenhaus-2og.svg",
          contentType: "image/svg+xml",
          size: 1480,
        },
      ],
      timestamp: isoOffset(nowMs, 0, -4, -10),
    }),

    // 5. Long 8-message back-and-forth thread (Yesterday -> Today)
    makeMessage({
      id: "msg-05a",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "l.schmidt@taunus-finanz.example.com",
        name: "Lukas Schmidt",
      },
      to: ["info@frankiflow.de"],
      subject: "Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Guten Tag,\n\nwir beziehen im nächsten Monat eine neue Büroetage an der Taunusanlage (1.200 m², 24 Arbeitsplätze, 3 Konferenzräume, Teeküche) und suchen einen festen Reinigungspartner. Können wir einen Besichtigungstermin vereinbaren?\n\nBeste Grüße\nLukas Schmidt",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -2, -6, 0),
    }),
    makeMessage({
      id: "msg-05b",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["l.schmidt@taunus-finanz.example.com"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Guten Tag Herr Schmidt,\n\nvielen Dank für Ihre Anfrage! Gerne kommen wir zur Besichtigung vorbei. Passt es Ihnen morgen um 10:00 Uhr oder 14:30 Uhr?\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      inReplyTo: "msg-05a",
      timestamp: isoOffset(nowMs, -2, -4, 0),
    }),
    makeMessage({
      id: "msg-05c",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "l.schmidt@taunus-finanz.example.com",
        name: "Lukas Schmidt",
      },
      to: ["info@frankiflow.de"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "14:30 Uhr passt perfekt. Bitte melden Sie sich am Empfang im 6. OG.\n\nViele Grüße\nLukas Schmidt",
      isRead: true,
      inReplyTo: "msg-05b",
      timestamp: isoOffset(nowMs, -2, -2, 0),
    }),
    makeMessage({
      id: "msg-05d",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["l.schmidt@taunus-finanz.example.com"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Vielen Dank für die angenehme Besichtigung heute! Im Anhang finden Sie unser detailliertes Angebot inklusive Glas- und Teeküchenservice.\n\nBeste Grüße\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-angebote"],
      attachments: [
        {
          id: "att-05-1",
          filename: "Angebot-Taunusanlage-1200qm.pdf",
          contentType: "application/pdf",
          size: 6150,
        },
      ],
      inReplyTo: "msg-05c",
      timestamp: isoOffset(nowMs, -1, -5, 0),
    }),
    makeMessage({
      id: "msg-05e",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "l.schmidt@taunus-finanz.example.com",
        name: "Lukas Schmidt",
      },
      to: ["info@frankiflow.de"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Danke für das schnelle Angebot! Eine Rückfrage zur Glasreinigung: Ist die Innenreinigung der gläsernen Konferenzraum-Trennwände einmal pro Woche enthalten?",
      isRead: true,
      inReplyTo: "msg-05d",
      timestamp: isoOffset(nowMs, -1, -3, -30),
    }),
    makeMessage({
      id: "msg-05f",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["l.schmidt@taunus-finanz.example.com"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Ja, genau — die Glastrennwände der drei Konferenzräume wischen wir jeden Freitag komplett streifenfrei mit ab.\n\nViele Grüße\nFrankiFlow",
      isRead: true,
      inReplyTo: "msg-05e",
      timestamp: isoOffset(nowMs, -1, -2, 0),
    }),
    makeMessage({
      id: "msg-05g",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "l.schmidt@taunus-finanz.example.com",
        name: "Lukas Schmidt",
      },
      to: ["info@frankiflow.de"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Perfekt, wir nehmen das Angebot so an! Können wir den Start auf den 1. des Monats legen? Bitte senden Sie uns noch die Terminbestätigung für die Schlüsselübergabe.",
      isRead: true,
      isStarred: true,
      labelIds: ["lbl-angebote", "lbl-termine"],
      inReplyTo: "msg-05f",
      timestamp: isoOffset(nowMs, 0, -6, 0),
    }),
    makeMessage({
      id: "msg-05h",
      threadId: "th-05",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["l.schmidt@taunus-finanz.example.com"],
      subject: "Re: Großprojekt: Reinigung Büroetage Taunusanlage (1.200 m²)",
      textBody:
        "Wunderbar, herzlichen Dank für Ihr Vertrauen! Wir bestätigen den Start zum 1. des Monats und kommen zur Schlüsselübergabe am Vortag um 11:00 Uhr vorbei.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      labelIds: ["lbl-termine"],
      inReplyTo: "msg-05g",
      timestamp: isoOffset(nowMs, 0, -1, -5),
    }),
  ];
}
