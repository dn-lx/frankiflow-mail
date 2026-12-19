// Demo mail, messages 6-15 (the last few days).
// Used by createSeedState in seed.ts; the order of the files is the order of the list.

import type { Message } from "../types.ts";
import { TEAM_SENDER, isoOffset, makeMessage } from "./seed-helpers.ts";

export function seedRecentMessages(nowMs: number): Message[] {
  const teamSender = { ...TEAM_SENDER };

  return [
    // 6. English Airbnb turnover (Today, team mailbox)
    makeMessage({
      id: "msg-06",
      threadId: "th-06",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: { address: "claire.bennett@example.org", name: "Claire Bennett" },
      to: ["team@frankiflow.de"],
      subject: "Airbnb turnover cleaning in Nordend – Saturday 11:00",
      textBody:
        "Hi FrankiFlow team,\n\nOur guests check out at 11:00 AM this Saturday at our 2-bedroom apartment in Nordend, and the next guests arrive at 15:00. Could you handle the full turnover including fresh linen change?\n\nThanks so much,\nClaire",
      isRead: false,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, 0, -2, -10),
    }),

    // 7. Payment reminder + PDF invoice (Yesterday)
    makeMessage({
      id: "msg-07",
      threadId: "th-07",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "buchhaltung@glanzwerk-bedarf.example.de",
        name: "Buchhaltung GlanzWerk",
      },
      to: ["info@frankiflow.de"],
      subject: "Zahlungserinnerung zu Rechnung RE-2026-1142",
      textBody:
        "Sehr geehrte Damen und Herren,\n\nfür Ihre Lieferung von Glasreiniger-Konzentrat und Wischbezügen liegt uns noch kein Zahlungseingang zu Rechnung RE-2026-1142 (428,40 €) vor. Im Anhang finden Sie die Rechnungskopie.\n\nFreundliche Grüße\nGlanzWerk Bedarf GmbH",
      isRead: false,
      labelIds: ["lbl-rechnungen"],
      attachments: [
        {
          id: "att-07-1",
          filename: "Rechnung-RE-2026-1142.pdf",
          contentType: "application/pdf",
          size: 5120,
        },
      ],
      timestamp: isoOffset(nowMs, -1, -2, 0),
    }),

    // 8. Reschedule Fensterreinigung (Yesterday, team)
    makeMessage({
      id: "msg-08",
      threadId: "th-08",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "t.becker@bockenheim-atelier.example.de",
        name: "Tobias Becker",
      },
      to: ["team@frankiflow.de"],
      subject: "Terminverschiebung Fensterreinigung Bockenheim",
      textBody:
        "Hallo Team,\n\nkönnen wir die geplante Fensterreinigung am Donnerstag von 09:00 Uhr auf 13:00 Uhr verschieben? Vormittags haben wir noch einen Handwerker im Studio.\n\nDanke vorab!\nTobias Becker",
      isRead: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, -1, -4, 0),
    }),

    // 9. Grundreinigung nach Auszug (Yesterday)
    makeMessage({
      id: "msg-09",
      threadId: "th-09",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "nina.keller@example.de", name: "Nina Keller" },
      to: ["info@frankiflow.de"],
      subject: "Anfrage Grundreinigung nach Auszug (78 m²)",
      textBody:
        "Guten Tag,\n\nam Ende des Monats übergebe ich meine 78 m² Wohnung in Bornheim an den Vermieter. Was kostet eine komplette Grundreinigung inklusive Backofen, Kühlschrank und Rollläden?\n\nViele Grüße\nNina Keller",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -1, -6, 0),
    }),

    // 10. HTML Newsletter 1 (intentionally remote images on reserved example domains to demonstrate image blocking)
    makeMessage({
      id: "msg-10",
      threadId: "th-10",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "newsletter@cleanpro-bedarf.example.com",
        name: "CleanPro Bedarf",
      },
      to: ["info@frankiflow.de"],
      subject: "Herbst-Aktion: Öko-Reinigungskonzentrate & Mikrofaser-Sets",
      textBody:
        "CleanPro Bedarf Herbst-Aktion: 15% Rabatt auf Öko-Reinigungskonzentrate und Mikrofasertücher für Gebäudereiniger in Frankfurt.",
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;"><img src="https://images.example.com/cleanpro-hero.jpg" alt="CleanPro Herbst-Aktion" style="width:100%;height:auto;border-radius:6px;margin-bottom:16px;" /><h2 style="color:#1F8A8A;margin:0 0 12px;">15% Rabatt auf Öko-Konzentrate</h2><p style="color:#334155;line-height:1.5;">Entdecken Sie unsere neuen biologisch abbaubaren Reiniger für Büro- und Treppenhausreinigung.</p><a href="https://cleanpro-bedarf.example.com/aktion" style="display:inline-block;padding:10px 18px;background:#1F8A8A;color:#ffffff;text-decoration:none;border-radius:6px;">Jetzt ansehen</a><img src="https://track.example.com/pixel-1.gif" width="1" height="1" alt="" style="display:block;border:0;" /></div>',
      isRead: false,
      timestamp: isoOffset(nowMs, -1, -8, 0),
    }),

    // 11. HTML Newsletter 2 (intentionally remote images on reserved example domains to demonstrate image blocking)
    makeMessage({
      id: "msg-11",
      threadId: "th-11",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "redaktion@gewerbe-frankfurt.example.org",
        name: "Frankfurter Gewerbe-Brief",
      },
      to: ["team@frankiflow.de"],
      subject: "Newsletter: Neue Arbeitsschutz-Hinweise für Dienstleister",
      textBody:
        "Frankfurter Gewerbe-Brief: Aktuelle Hinweise zu Ergonomie, Hautschutz und nachhaltiger Reinigung in Rhein-Main.",
      htmlBody:
        '<div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #cbd5e1;"><img src="https://images.example.com/gewerbe-banner.jpg" alt="Frankfurter Gewerbe-Brief" style="width:100%;height:auto;margin-bottom:14px;" /><h2 style="color:#0f172a;font-size:20px;">Nachhaltige Gebäudereinigung im Rhein-Main-Gebiet</h2><p style="color:#475569;font-size:15px;">Lesen Sie unsere kompakte Übersicht zu neuen Dosiersystemen und Hautschutzplänen für mobile Reinigungsteams.</p><img src="https://track.example.com/pixel-2.gif" width="1" height="1" alt="" /></div>',
      isRead: true,
      timestamp: isoOffset(nowMs, -2, -3, 0),
    }),

    // 12. Job application with CV PDF
    makeMessage({
      id: "msg-12",
      threadId: "th-12",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: { address: "elena.popescu@example.de", name: "Elena Popescu" },
      to: ["info@frankiflow.de"],
      subject: "Bewerbung als Reinigungskraft (Vollzeit / Teilzeit)",
      textBody:
        "Sehr geehrtes FrankiFlow-Team,\n\nich bewerbe mich hiermit als Reinigungskraft für Frankfurt und Umgebung. Ich habe fünf Jahre Erfahrung in der Büro- und Treppenhausreinigung und besitze einen Führerschein Klasse B.\n\nMeinen Lebenslauf finden Sie im Anhang.\n\nMit freundlichen Grüßen\nElena Popescu",
      isRead: false,
      attachments: [
        {
          id: "att-12-1",
          filename: "Lebenslauf-Elena-Popescu.pdf",
          contentType: "application/pdf",
          size: 7340,
        },
      ],
      timestamp: isoOffset(nowMs, -2, -5, 0),
    }),

    // 13. Team Schlüsselübergabe (2 messages)
    makeMessage({
      id: "msg-13a",
      threadId: "th-13",
      mailboxId: "mb-team",
      direction: "inbound",
      folder: "inbox",
      from: { address: "jan.meyer@example.de", name: "Jan Meyer" },
      to: ["team@frankiflow.de"],
      subject: "Schlüsselübergabe Objekt Europaviertel",
      textBody:
        "Hallo zusammen,\n\nhabe den Transponder für das Objekt Europa-Allee 88 heute abgeholt. Soll ich ihn heute Abend im Büro vorbeibringen?",
      isRead: true,
      labelIds: ["lbl-termine"],
      timestamp: isoOffset(nowMs, -2, -9, 0),
    }),
    makeMessage({
      id: "msg-13b",
      threadId: "th-13",
      mailboxId: "mb-team",
      direction: "outbound",
      folder: "sent",
      from: teamSender,
      to: ["jan.meyer@example.de"],
      subject: "Re: Schlüsselübergabe Objekt Europaviertel",
      textBody:
        "Hi Jan, super! Ja, leg ihn einfach in das Schlüsselfach B im Büro. Danke dir!",
      isRead: true,
      inReplyTo: "msg-13a",
      timestamp: isoOffset(nowMs, -2, -7, 0),
    }),

    // 14. Supplier order
    makeMessage({
      id: "msg-14",
      threadId: "th-14",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "bestellung@cleanpro-bedarf.example.com",
        name: "CleanPro Bestellservice",
      },
      to: ["info@frankiflow.de"],
      subject: "Bestellbestätigung #CP-88412 – Reinigungsmittel & Tücher",
      textBody:
        "Vielen Dank für Ihre Bestellung #CP-88412:\n- 6x Neutralreiniger 10L\n- 40x Mikrofasertuch Blau\n- 10x Glaswischer-Ersatzgummi\n\nVoraussichtliche Lieferung: Übermorgen zwischen 09:00 und 12:00 Uhr.",
      isRead: true,
      labelIds: ["lbl-rechnungen"],
      timestamp: isoOffset(nowMs, -3, -2, 0),
    }),

    // 15. English quote request
    makeMessage({
      id: "msg-15",
      threadId: "th-15",
      mailboxId: "mb-info",
      direction: "inbound",
      folder: "inbox",
      from: {
        address: "david.miller@apex-design.example.com",
        name: "David Miller",
      },
      to: ["info@frankiflow.de"],
      subject: "Quote request: Monthly office cleaning at Mainzer Landstraße",
      textBody:
        "Hello,\n\nWe run a 180 sqm design studio on Mainzer Landstraße and would like a quote for weekly evening cleaning plus monthly window cleaning.\n\nBest regards,\nDavid Miller",
      isRead: true,
      labelIds: ["lbl-angebote"],
      timestamp: isoOffset(nowMs, -3, -5, 0),
    }),
  ];
}
