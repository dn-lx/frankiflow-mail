// The fixed demo data around the mail: mailboxes, labels, signatures, templates
// and contacts. Used by createSeedState in seed.ts.

import type { Contact, Label, Mailbox, Signature, Template } from "../types.ts";
import { isoOffset } from "./seed-helpers.ts";

export function seedMailboxes(): Mailbox[] {
  return [
    {
      id: "mb-info",
      address: "info@frankiflow.de",
      displayName: "FrankiFlow",
      isPrimary: true,
      canSend: true,
    },
    {
      id: "mb-team",
      address: "team@frankiflow.de",
      displayName: "FrankiFlow Team",
      isPrimary: false,
      canSend: true,
    },
  ];
}

export function seedLabels(): Label[] {
  return [
    { id: "lbl-angebote", name: "Angebote", color: "#1F8A8A" },
    { id: "lbl-termine", name: "Termine", color: "#3B6FD8" },
    { id: "lbl-rechnungen", name: "Rechnungen", color: "#B7791F" },
    { id: "lbl-privat", name: "Privat", color: "#8E5BD0" },
  ];
}

export function seedSignatures(): Signature[] {
  return [
    {
      id: "sig-info",
      mailboxId: "mb-info",
      html: "<p>Mit freundlichen Grüßen<br><strong>FrankiFlow Reinigung Frankfurt</strong><br>info@frankiflow.de · Musterstraße 14, 60311 Frankfurt</p>",
      isDefault: true,
    },
    {
      id: "sig-team",
      mailboxId: "mb-team",
      html: "<p>Viele Grüße<br><strong>Einsatzplanung FrankiFlow Team</strong><br>team@frankiflow.de</p>",
      isDefault: true,
    },
  ];
}

export function seedTemplates(): Template[] {
  return [
    {
      id: "tpl-angebot",
      name: "Angebot senden",
      subject: "Ihr Reinigungsangebot von FrankiFlow",
      html: "<p>Guten Tag,</p><p>vielen Dank für Ihre Anfrage. Im Anhang senden wir Ihnen unser unverbindliches Angebot für die gewünschte Reinigung in Frankfurt.</p><p>Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.</p>",
    },
    {
      id: "tpl-termin",
      name: "Terminbestätigung",
      subject: "Terminbestätigung für Ihre Reinigung",
      html: "<p>Guten Tag,</p><p>gerne bestätigen wir Ihren Reinigungstermin am {{Datum}} um {{Uhrzeit}} Uhr. Unser Team bringt alle benötigten Reinigungsmittel mit.</p>",
    },
  ];
}

export function seedContacts(nowMs: number): Contact[] {
  return [
    {
      address: "katrin.weber@example.de",
      name: "Katrin Weber",
      lastUsedAt: isoOffset(nowMs, 0, -1),
    },
    {
      address: "l.schmidt@taunus-finanz.example.com",
      name: "Lukas Schmidt",
      lastUsedAt: isoOffset(nowMs, 0, -1),
    },
    {
      address: "hausverwaltung@mainblick-hv.example.de",
      name: "Sabine Krüger",
      lastUsedAt: isoOffset(nowMs, 0, -3),
    },
    {
      address: "claire.bennett@example.org",
      name: "Claire Bennett",
      lastUsedAt: isoOffset(nowMs, 0, -2),
    },
    {
      address: "m.hoffmann@nordstern-beratung.example.de",
      name: "Markus Hoffmann",
      lastUsedAt: isoOffset(nowMs, 0, -2),
    },
    {
      address: "jan.meyer@example.de",
      name: "Jan Meyer",
      lastUsedAt: isoOffset(nowMs, -2, -7),
    },
    {
      address: "sofia.lange@example.de",
      name: "Sofia Lange",
      lastUsedAt: isoOffset(nowMs, -3, -3),
    },
  ];
}
