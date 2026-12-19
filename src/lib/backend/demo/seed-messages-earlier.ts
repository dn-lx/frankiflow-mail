// Demo mail, messages 16-28 (the last few weeks).
// Used by createSeedState in seed.ts; the order of the files is the order of the list.

import type { Message } from "../types.ts";
import { INFO_SENDER, isoOffset, makeMessage } from "./seed-helpers.ts";

export function seedEarlierMessages(nowMs: number): Message[] {
  const infoSender = { ...INFO_SENDER };

  return [
    // 16. Angebot Fensterreinigung Wintergarten (2 messages)
    makeMessage({
      id: "msg-16a",
      threadId: "th-16",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "h.krause@example.de", name: "Hanna Krause" },
      to: ["info@frankiflow.de"],
      subject: "Fensterreinigung Wintergarten in Riedberg",
      textBody:
        "Guten Tag,\n\nunser Wintergarten hat 18 Glasflächen inkl. Glasdach. Können Sie uns ein Festpreis-Angebot machen?\n\nViele Grüße\nHanna Krause",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -4, -4, 0),
    }),
    makeMessage({
      id: "msg-16b",
      threadId: "th-16",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["h.krause@example.de"],
      subject: "Re: Fensterreinigung Wintergarten in Riedberg",
      textBody:
        "Guten Tag Frau Krause,\n\nfür die komplette Reinigung Ihres Wintergartens inkl. Glasdach und Rahmen bieten wir Ihnen einen Festpreis von 195 € brutto an.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      inReplyTo: "msg-16a",
      timestamp: isoOffset(nowMs, -4, -1, 0),
    }),

    // 17. Team internal question
    makeMessage({
      id: "msg-17",
      threadId: "th-17",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: { address: "sofia.lange@example.de", name: "Sofia Lange" },
      to: ["team@frankiflow.de"],
      subject: "Nachschub Entkalker & Einweghandschuhe Größe M",
      textBody:
        "Hallo, im Fahrzeug 2 ist der Sanitär-Entkalker fast leer und wir brauchen noch zwei Packungen Handschuhe in Größe M. Können wir das für Montag bereitlegen?",
      isRead: false,
      timestamp: isoOffset(nowMs, -4, -6, 0),
    }),

    // 18. Starred Terminbestätigung Praxisreinigung
    makeMessage({
      id: "msg-18",
      threadId: "th-18",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "praxis@zahnmedizin-gallus.example.de",
        name: "Dr. Miriam Roth",
      },
      to: ["info@frankiflow.de"],
      subject: "Terminbestätigung Praxisreinigung Gallus",
      textBody:
        "Guten Tag,\n\nwir bestätigen die tägliche Abendreinigung unserer Zahnarztpraxis ab dem 15. des Monats jeweils ab 19:30 Uhr.\n\nVielen Dank und herzliche Grüße\nDr. Miriam Roth",
      isRead: true,
      isStarred: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, -5, -3, 0),
    }),

    // 19. English Airbnb weekend
    makeMessage({
      id: "msg-19",
      threadId: "th-19",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "marco.rossi@example.com", name: "Marco Rossi" },
      to: ["info@frankiflow.de"],
      subject: "Airbnb check-out clean near Hauptbahnhof",
      textBody:
        "Hi there, we have two studio apartments near Hauptbahnhof that need reliable turnover cleaning every Sunday morning. Are you available?",
      isRead: true,
      timestamp: isoOffset(nowMs, -6, -4, 0),
    }),

    // 20. Team Privat label
    makeMessage({
      id: "msg-20",
      threadId: "th-20",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: { address: "jan.meyer@example.de", name: "Jan Meyer" },
      to: ["team@frankiflow.de"],
      subject: "Terminvorschläge Team-Abendessen in Sachsenhausen",
      textBody:
        "Hey alle zusammen, sollen wir für unser Team-Abendessen den nächsten Donnerstag oder den Freitag übernächste Woche nehmen?",
      isRead: true,
      labelIds: ["lbl-privat"],
      timestamp: isoOffset(nowMs, -7, -2, 0),
    }),

    // 21. Treppenhaus 14-tägig (2 messages)
    makeMessage({
      id: "msg-21a",
      threadId: "th-21",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "weg@hoechst-altstadt.example.de",
        name: "WEG Altstadt Höchst",
      },
      to: ["info@frankiflow.de"],
      subject: "Treppenhausreinigung 14-tägig in Höchst",
      textBody:
        "Guten Tag, unsere Eigentümergemeinschaft sucht für ein 3-Parteien-Haus eine 14-tägige Treppenhausreinigung inklusive Briefkastenanlage.",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -8, -5, 0),
    }),
    makeMessage({
      id: "msg-21b",
      threadId: "th-21",
      mailboxId: "mb-info",
      direction: "outbound",
      folder: "sent",
      from: infoSender,
      to: ["weg@hoechst-altstadt.example.de"],
      subject: "Re: Treppenhausreinigung 14-tägig in Höchst",
      textBody:
        "Guten Tag,\n\nvielen Dank für Ihre Anfrage. Gerne übernehmen wir Ihr Objekt im 14-Tage-Rhythmus für 89 € netto pro Monat.\n\nMit freundlichen Grüßen\nFrankiFlow",
      isRead: true,
      inReplyTo: "msg-21a",
      timestamp: isoOffset(nowMs, -8, -2, 0),
    }),

    // 22. Incoming invoice PDF
    makeMessage({
      id: "msg-22",
      threadId: "th-22",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "service@fuhrpark-rheinmain.example.de",
        name: "Fuhrpark RheinMain",
      },
      to: ["info@frankiflow.de"],
      subject: "Rechnung Inspektion Transporter F-FF 204",
      textBody:
        "Guten Tag,\n\nanbei erhalten Sie die Rechnung für die Jahresinspektion Ihres Transporters F-FF 204.",
      isRead: true,
      labelIds: ["lbl-rechnungen"],
      attachments: [
        {
          id: "att-22-1",
          filename: "Rechnung-Inspektion-F-FF-204.pdf",
          contentType: "application/pdf",
          size: 4390,
        },
      ],
      timestamp: isoOffset(nowMs, -9, -4, 0),
    }),

    // 23. Grundreinigung Fliesen
    makeMessage({
      id: "msg-23",
      threadId: "th-23",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "info@cafe-mainufer.example.de", name: "Café Mainufer" },
      to: ["info@frankiflow.de"],
      subject: "Grundreinigung Fliesen & Fugen im Gastraum",
      textBody:
        "Hallo FrankiFlow, wir schließen am kommenden Montag für einen Ruhetag und möchten gerne eine maschinelle Grundreinigung unserer Fliesen im Gastraum buchen.",
      isRead: true,
      timestamp: isoOffset(nowMs, -10, -3, 0),
    }),

    // 24. Krankmeldung Team
    makeMessage({
      id: "msg-24",
      threadId: "th-24",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: { address: "sofia.lange@example.de", name: "Sofia Lange" },
      to: ["team@frankiflow.de"],
      subject: "Vertretung für Tour Ostend am Donnerstag",
      textBody:
        "Hallo Team, ich habe meinen Arzttermin verschoben und kann die Tour Ostend am Donnerstag doch wie geplant übernehmen.",
      isRead: true,
      timestamp: isoOffset(nowMs, -12, -2, 0),
    }),

    // 25. English follow-up
    makeMessage({
      id: "msg-25",
      threadId: "th-25",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "sarah.jenkins@example.com", name: "Sarah Jenkins" },
      to: ["info@frankiflow.de"],
      subject: "Follow-up: Carpet cleaning quote for conference rooms",
      textBody:
        "Hi FrankiFlow,\n\nThanks for the carpet cleaning estimate. Our facilities manager approved it—could we schedule it for a Saturday later this month?",
      isRead: true,
      timestamp: isoOffset(nowMs, -14, -5, 0),
    }),

    // 26. Fensterreinigung Kita
    makeMessage({
      id: "msg-26",
      threadId: "th-26",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "leitung@kita-sonnenschein.example.org",
        name: "Kita Sonnenschein",
      },
      to: ["info@frankiflow.de"],
      subject: "Termin für halbjährliche Fensterreinigung",
      textBody:
        "Liebe Frau/Herr FrankiFlow, wir würden gerne wieder einen Samstagstermin für unsere halbjährliche Fensterreinigung abstimmen.",
      isRead: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, -18, -4, 0),
    }),

    // 27. Wohnungsreinigung Niederrad
    makeMessage({
      id: "msg-27",
      threadId: "th-27",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "felix.baumann@example.de", name: "Felix Baumann" },
      to: ["info@frankiflow.de"],
      subject: "Einmalige Wohnungsreinigung in Niederrad",
      textBody:
        "Guten Tag, ich suche für meine 60 m² Wohnung in Niederrad eine einmalige Intensivreinigung vor einem Familienbesuch.",
      isRead: true,
      timestamp: isoOffset(nowMs, -22, -6, 0),
    }),

    // 28. Fortbildung Team
    makeMessage({
      id: "msg-28",
      threadId: "th-28",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "schulung@sicher-arbeiten.example.org",
        name: "Akademie Sicher Arbeiten",
      },
      to: ["team@frankiflow.de"],
      subject: "Unterlagen: Unterweisung Arbeitssicherheit & Gefahrstoffe",
      textBody:
        "Guten Tag, anbei finden Sie die Teilnahmebescheinigungen für Ihre Mitarbeiter zur jährlichen Arbeitssicherheits-Unterweisung.",
      isRead: true,
      labelIds: ["lbl-privat"],
      timestamp: isoOffset(nowMs, -26, -3, 0),
    }),
  ];
}
